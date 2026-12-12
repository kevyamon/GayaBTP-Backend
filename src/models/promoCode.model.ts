import { Schema, model, Document, Model, Types } from 'mongoose';

export type PromoDiscountType = 'percentage' | 'fixed';
export type PromoStatus = 'active' | 'inactive';

export interface IPromoCode extends Document {
  _id: Types.ObjectId;
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  startsAt: Date;
  endsAt: Date;
  maxUses: number;
  usedCount: number;
  status: PromoStatus;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const promoCodeSchema = new Schema<IPromoCode>(
  {
    code: {
      type: String,
      required: [true, 'Le code promotionnel est obligatoire'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 32,
      index: true,
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: true,
    },
    discountValue: {
      type: Number,
      required: true,
      min: 1,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    endsAt: {
      type: Date,
      required: true,
    },
    maxUses: {
      type: Number,
      default: 0,
      min: 0,
    },
    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

promoCodeSchema.index({ status: 1, startsAt: 1, endsAt: 1 });

export const PromoCode: Model<IPromoCode> = model<IPromoCode>('PromoCode', promoCodeSchema);
