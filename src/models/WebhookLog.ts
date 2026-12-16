import { Schema, model } from 'mongoose';

const webhookLogSchema = new Schema(
  {
    razorpayEventId: { type: String, required: true, unique: true },
    event: String,
  },
  { timestamps: true },
);

export const WebhookLog = model('WebhookLog', webhookLogSchema);
