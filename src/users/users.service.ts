import { Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(createUserDto: CreateUserDto) {
    const { password, ...userData } = createUserDto;
    const hashedPassword = await bcrypt.hash(password, 10);
    return this.prisma.user.create({
      data: {
        ...userData,
        password: hashedPassword,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });
  }

  findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });
  }

  findOne(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        verified: true,
        createdAt: true,
      },
    });
  }

  findOneByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  /**
   * Creates an account that cannot sign in until its code is confirmed.
   *
   * @param data - Credentials plus the code mailed to the address.
   * @returns The created user.
   */
  async createUnverified(data: {
    email: string;
    password: string;
    name?: string;
    verificationCode: string;
    verificationCodeExpiresAt: Date;
  }) {
    const { password, ...rest } = data;
    return this.prisma.user.create({
      data: {
        ...rest,
        password: await bcrypt.hash(password, 10),
        verified: false,
      },
    });
  }

  /**
   * Replaces the pending verification code of an account.
   *
   * @param id - The account to reissue a code for.
   * @param code - The new code.
   * @param expiresAt - When the new code stops being accepted.
   * @returns The updated user.
   */
  setVerificationCode(id: number, code: string, expiresAt: Date) {
    return this.prisma.user.update({
      where: { id },
      data: { verificationCode: code, verificationCodeExpiresAt: expiresAt },
    });
  }

  /**
   * Marks an account as verified and burns its code.
   *
   * @param id - The account to confirm.
   * @returns The updated user.
   */
  markVerified(id: number) {
    return this.prisma.user.update({
      where: { id },
      data: { verified: true, verificationCode: null, verificationCodeExpiresAt: null },
    });
  }

  update(id: number, updateUserDto: UpdateUserDto) {
    return this.prisma.user.update({
      where: { id },
      data: updateUserDto,
    });
  }

  remove(id: number) {
    return this.prisma.user.delete({
      where: { id },
    });
  }
}
