import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import * as bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';

/** How long a mailed code stays valid, in minutes. */
export const OTP_TTL_MINUTES = 15;

/**
 * Draws a fresh verification code.
 *
 * @returns Six digits, zero-padded so every code is the same width.
 */
function randomCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private mailService: MailService,
  ) {}

  /**
   * Opens an account and mails the code that activates it.
   *
   * @param email - Address the account is keyed on.
   * @param pass - Chosen password.
   * @param name - Optional display name.
   * @param clientIp - Origin of the request, shown in the email.
   * @returns The address now awaiting confirmation.
   * @throws ConflictException When the address is already taken.
   * @throws ServiceUnavailableException When the code cannot be mailed, in
   *   which case the account is dropped again so the address stays free.
   */
  async register(email: string, pass: string, name?: string, clientIp?: string) {
    const existingUser = await this.usersService.findOneByEmail(email);
    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const code = randomCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);
    const user = await this.usersService.createUnverified({
      email,
      password: pass,
      name,
      verificationCode: code,
      verificationCodeExpiresAt: expiresAt,
    });

    try {
      await this.mailService.sendOtpCode(email, code, expiresAt, clientIp);
    } catch {
      await this.usersService.remove(user.id);
      throw new ServiceUnavailableException('Could not send the verification email');
    }

    return { status: 'verification_required' as const, email };
  }

  /**
   * Confirms an address with the code mailed to it, which both activates the
   * account and signs it in.
   *
   * @param email - Address being confirmed.
   * @param code - Code the user typed back.
   * @returns A signed token and the account behind it.
   * @throws UnauthorizedException When the code is wrong, spent or expired.
   */
  async verify(email: string, code: string) {
    const user = await this.usersService.findOneByEmail(email);
    const expiresAt = user?.verificationCodeExpiresAt;
    if (
      !user ||
      user.verified ||
      user.verificationCode !== code ||
      !expiresAt ||
      expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }
    return this.session(await this.usersService.markVerified(user.id));
  }

  /**
   * Mails a fresh code to an account still waiting to be confirmed.
   *
   * @param email - Address to send to.
   * @param clientIp - Origin of the request, shown in the email.
   * @returns The address still awaiting confirmation.
   * @throws NotFoundException When no account carries the address.
   * @throws ConflictException When the address is already confirmed.
   * @throws ServiceUnavailableException When the code cannot be mailed.
   */
  async resendCode(email: string, clientIp?: string) {
    const user = await this.usersService.findOneByEmail(email);
    if (!user) {
      throw new NotFoundException('No account for this email');
    }
    if (user.verified) {
      throw new ConflictException('Email already verified');
    }

    const code = randomCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);
    await this.usersService.setVerificationCode(user.id, code, expiresAt);

    try {
      await this.mailService.sendOtpCode(email, code, expiresAt, clientIp);
    } catch {
      throw new ServiceUnavailableException('Could not send the verification email');
    }

    return { status: 'verification_required' as const, email };
  }

  /**
   * Signs in with an existing, confirmed account.
   *
   * @param email - Account address.
   * @param pass - Account password.
   * @returns A signed token and the account behind it.
   * @throws UnauthorizedException When the credentials do not match.
   * @throws ForbiddenException When the address was never confirmed.
   */
  async login(email: string, pass: string) {
    const user = await this.usersService.findOneByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const isMatch = await bcrypt.compare(pass, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (!user.verified) {
      throw new ForbiddenException('Email not verified');
    }
    return this.session(user);
  }

  /**
   * Builds the payload every successful credential exchange hands back.
   *
   * @param user - The account being signed in.
   * @returns The access token and the public shape of the account.
   */
  private async session(user: User) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: await this.jwtService.signAsync(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        verified: user.verified,
        createdAt: user.createdAt,
      },
    };
  }
}
