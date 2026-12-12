import { Schema, model, Document, Model, Types } from 'mongoose';

export type TestimonialStatus = 'submitted' | 'pending_review' | 'approved' | 'rejected';
export type TestimonialDisplayMode = 'normal' | 'featured';

export interface ITestimonial extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  authorName: string;
  authorRole: string;
  content: string;
  rating: number;
  status: TestimonialStatus;
  displayMode: TestimonialDisplayMode;
  reviewedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const testimonialSchema = new Schema<ITestimonial>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    authorName: {
      type: String,
      required: [true, 'Le nom de l auteur est obligatoire'],
      trim: true,
      maxlength: 100,
    },
    authorRole: {
      type: String,
      required: [true, 'Le profil ou la ville est obligatoire'],
      trim: true,
      maxlength: 100,
    },
    content: {
      type: String,
      required: [true, 'Le contenu du temoignage est obligatoire'],
      trim: true,
      maxlength: 600,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 5,
    },
    status: {
      type: String,
      enum: ['submitted', 'pending_review', 'approved', 'rejected'],
      default: 'pending_review',
      index: true,
    },
    displayMode: {
      type: String,
      enum: ['normal', 'featured'],
      default: 'normal',
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

testimonialSchema.index({ status: 1, displayMode: 1, createdAt: -1 });

export const Testimonial: Model<ITestimonial> = model<ITestimonial>(
  'Testimonial',
  testimonialSchema
);
