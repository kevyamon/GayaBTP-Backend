import { Schema, model, Document, Model, Types } from 'mongoose';

export interface ISurveyResponse extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  rating: number;
  suggestion?: string;
  comment?: string;
  pageContext?: string;
  createdAt: Date;
  updatedAt: Date;
}

const surveyResponseSchema = new Schema<ISurveyResponse>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    rating: {
      type: Number,
      required: [true, 'La note sur 5 est obligatoire'],
      min: 1,
      max: 5,
      index: true,
    },
    suggestion: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    pageContext: {
      type: String,
      trim: true,
      maxlength: 120,
    },
  },
  {
    timestamps: true,
  }
);

surveyResponseSchema.index({ createdAt: -1 });

export const SurveyResponse: Model<ISurveyResponse> = model<ISurveyResponse>(
  'SurveyResponse',
  surveyResponseSchema
);
