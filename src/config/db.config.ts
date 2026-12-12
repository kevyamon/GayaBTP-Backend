import mongoose from 'mongoose';
import { env } from './env.config';
import { logger } from '../utils/logger';

let connectionPromise: Promise<typeof mongoose> | null = null;

export const connectDB = async (exitOnFailure: boolean = true): Promise<void> => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  try {
    mongoose.set('strictQuery', true);

    const connectionOptions: mongoose.ConnectOptions = {
      autoIndex: env.NODE_ENV === 'development',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    };

    if (!connectionPromise) {
      connectionPromise = mongoose.connect(env.MONGODB_URI, connectionOptions);
    }

    await connectionPromise;
    logger.info('SYSTEM', 'Connexion a la base de donnees MongoDB Atlas etablie avec succes');
  } catch (error) {
    connectionPromise = null;
    logger.error('SYSTEM', 'Echec de la connexion initiale a MongoDB', error);
    if (exitOnFailure) {
      process.exit(1);
    }
    throw error;
  }
};

mongoose.connection.on('disconnected', () => {
  connectionPromise = null;
  logger.warn('SYSTEM', 'Connexion MongoDB perdue. Tentative de reconnexion automatique...');
});

mongoose.connection.on('reconnected', () => {
  logger.info('SYSTEM', 'Connexion MongoDB retablie avec succes');
});

mongoose.connection.on('error', (err) => {
  logger.error('SYSTEM', 'Erreur de connexion MongoDB', err);
});

export const closeDB = async (): Promise<void> => {
  try {
    await mongoose.connection.close();
    logger.info('SYSTEM', 'Connexion MongoDB fermee proprement');
  } catch (error) {
    logger.error('SYSTEM', 'Erreur lors de la fermeture de la connexion MongoDB', error);
  }
};
