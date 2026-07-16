import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../db/client';

const JWT_SECRET = process.env.JWT_SECRET ?? 'evo-duel-secret-change-me';
const JWT_EXPIRES = '7d';

export interface AuthPayload {
  userId: string;
  username: string;
}

export async function registerUser(username: string, password: string) {
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) throw new Error('USERNAME_TAKEN');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { username, passwordHash },
    select: { id: true, username: true, createdAt: true },
  });

  const token = jwt.sign({ userId: user.id, username: user.username } as AuthPayload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES,
  });

  return { user, token };
}

export async function loginUser(username: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) throw new Error('INVALID_CREDENTIALS');

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new Error('INVALID_CREDENTIALS');

  const token = jwt.sign({ userId: user.id, username: user.username } as AuthPayload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES,
  });

  return { user: { id: user.id, username: user.username, createdAt: user.createdAt }, token };
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, JWT_SECRET) as AuthPayload;
}
