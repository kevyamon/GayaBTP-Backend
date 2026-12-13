import { Schema, model, Document, Model, Types } from 'mongoose';

export interface ISystemSetting extends Document {
  _id: Types.ObjectId;
  key: string;
  isFreeModeEnabled: boolean;
  freeModeBannerMessage: string;
  contactAddress: string;
  contactPhone: string;
  contactEmail: string;
  contactWebsite: string;
  contactWhatsapp: string;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global_config',
      index: true,
    },
    isFreeModeEnabled: {
      type: Boolean,
      required: true,
      default: true,
    },
    freeModeBannerMessage: {
      type: String,
      default: 'Offre de lancement : Toutes les fonctionnalités professionnelles sont actuellement 100% gratuites.',
      trim: true,
      maxlength: 300,
    },
    contactAddress: {
      type: String,
      default: 'Abidjan, Cocody Riviera — Côte d’Ivoire',
      trim: true,
      maxlength: 200,
    },
    contactPhone: {
      type: String,
      default: '+225 07 00 00 00 00',
      trim: true,
      maxlength: 40,
    },
    contactEmail: {
      type: String,
      default: 'contact@gayabtp.ci',
      trim: true,
      maxlength: 120,
    },
    contactWebsite: {
      type: String,
      default: 'https://gayabtp.com',
      trim: true,
      maxlength: 160,
    },
    contactWhatsapp: {
      type: String,
      default: '',
      trim: true,
      maxlength: 40,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export const SystemSetting: Model<ISystemSetting> = model<ISystemSetting>(
  'SystemSetting',
  systemSettingSchema
);
