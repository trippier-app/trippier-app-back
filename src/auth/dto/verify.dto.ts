import { IsEmail, IsNotEmpty, IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyDto {
  @ApiProperty({ example: 'user@example.com', description: 'The email being confirmed' })
  @IsEmail({}, { message: 'Invalid email format' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @ApiProperty({ example: '048213', description: 'The six-digit code sent by email' })
  @IsString()
  @IsNotEmpty({ message: 'Code is required' })
  @Matches(/^\d{6}$/, { message: 'Code must be six digits' })
  code: string;
}
