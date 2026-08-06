import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('MailService', () => {
  const sendMail = jest.fn();
  const createTransport = nodemailer.createTransport as unknown as jest.Mock;

  /**
   * Builds the service over a config returning the given values.
   *
   * @param settings - SMTP settings the environment exposes.
   * @returns The instantiated service.
   */
  async function build(settings: Record<string, string | undefined>): Promise<MailService> {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        {
          provide: ConfigService,
          useValue: { get: (key: string) => settings[key] },
        },
      ],
    }).compile();
    return module.get<MailService>(MailService);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    sendMail.mockResolvedValue({});
    createTransport.mockReturnValue({ sendMail });
  });

  describe('transport', () => {
    it('should fall back to the host gateway and Mailhog port', async () => {
      await build({});

      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ host: 'host.docker.internal', port: 1025, secure: false }),
      );
    });

    it('should take the configured host, port and credentials', async () => {
      await build({
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_USER: 'postmaster',
        SMTP_PASS: 'hunter2',
      });

      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          host: 'smtp.example.com',
          port: 587,
          auth: { user: 'postmaster', pass: 'hunter2' },
        }),
      );
    });

    it('should leave auth off when no credentials are configured', async () => {
      await build({ SMTP_HOST: 'smtp.example.com' });

      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ auth: undefined, ignoreTLS: true }),
      );
    });
  });

  describe('sendOtpCode', () => {
    const expiresAt = new Date('2026-08-06T12:15:00Z');

    it('should put the code in the subject and address the recipient', async () => {
      const service = await build({ SMTP_FROM: 'noreply@trippier.dev' });

      await service.sendOtpCode('user@example.com', '048213', expiresAt, '10.0.0.1');

      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'noreply@trippier.dev',
          to: 'user@example.com',
          subject: expect.stringContaining('048213') as string,
        }),
      );
    });

    it('should render each digit and the expiry into the body', async () => {
      const service = await build({});

      await service.sendOtpCode('user@example.com', '048213', expiresAt);

      const [{ html }] = sendMail.mock.calls[0] as [{ html: string }];
      expect(html).toContain('user@example.com');
      expect(html).toContain('12:15 UTC');
      for (const digit of '048213') {
        expect(html).toContain(`>${digit}</td>`);
      }
    });

    it('should show an em dash when the caller ip is unknown', async () => {
      const service = await build({});

      await service.sendOtpCode('user@example.com', '048213', expiresAt);

      const [{ html }] = sendMail.mock.calls[0] as [{ html: string }];
      expect(html).toContain('—');
    });

    it('should pad a short code out to six keycaps', async () => {
      const service = await build({});

      await service.sendOtpCode('user@example.com', '123', expiresAt);

      const [{ html }] = sendMail.mock.calls[0] as [{ html: string }];
      expect(html.match(/height:64px/g)).toHaveLength(6);
    });

    it('should let a transport failure surface to the caller', async () => {
      sendMail.mockRejectedValue(new Error('smtp down'));
      const service = await build({});

      await expect(service.sendOtpCode('user@example.com', '048213', expiresAt)).rejects.toThrow(
        'smtp down',
      );
    });
  });
});
