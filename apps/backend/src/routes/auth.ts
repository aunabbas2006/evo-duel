import { Router, Request, Response } from 'express';
import { registerUser, loginUser } from '../services/AuthService';

export const authRouter = Router();

authRouter.post('/register', async (req: Request, res: Response) => {
  const { username, password } = req.body ?? {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'Username must be 3–20 characters.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  try {
    const result = await registerUser(username, password);
    return res.status(201).json(result);
  } catch (err: any) {
    if (err.message === 'USERNAME_TAKEN') {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    console.error('[Auth] register error:', err);
    return res.status(500).json({ error: 'Registration failed.' });
  }
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const { username, password } = req.body ?? {};

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  try {
    const result = await loginUser(username, password);
    return res.json(result);
  } catch (err: any) {
    if (err.message === 'INVALID_CREDENTIALS') {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    console.error('[Auth] login error:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});
