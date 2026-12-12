import { Request, Response } from 'express';
import app from './app';
import { connectDB } from './config/db.config';
import { logger } from './utils/logger';

export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    await connectDB(false);
    app(req, res);
  } catch (error) {
    logger.error('SYSTEM', 'Erreur de connexion MongoDB sur fonction Vercel', error);
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_ERROR',
        message: 'Service temporairement indisponible. Veuillez réessayer dans un instant.',
      },
    });
  }
}
