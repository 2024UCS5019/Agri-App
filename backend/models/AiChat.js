const mongoose = require('mongoose');

const aiReplySchema = new mongoose.Schema(
  {
    answer: {
      type: String,
      required: true,
      trim: true,
    },
    steps: {
      type: [String],
      default: [],
    },
    cost: {
      type: String,
      default: '₹0',
    },
    warning: {
      type: String,
      default: '',
    },
    confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: 85,
    },
    followups: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const aiChatSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
    },
    question: {
      type: String,
      required: [true, 'Question is required'],
      trim: true,
      maxlength: 1000,
    },
    crop: {
      type: String,
      default: 'Paddy',
    },
    soil: {
      type: String,
      default: 'Red',
    },
    implement: {
      type: String,
      default: 'Rotavator',
    },
    language: {
      type: String,
      enum: ['en', 'ta'],
      default: 'en',
    },
    attachmentName: {
      type: String,
      default: '',
    },
    attachmentKind: {
      type: String,
      enum: ['image', 'pdf', 'text', ''],
      default: '',
    },
    reply: {
      type: aiReplySchema,
      required: true,
    },
  },
  {
    collection: 'aiChats',
    timestamps: true,
  }
);

const AiChat = mongoose.models.AiChat || mongoose.model('AiChat', aiChatSchema);

module.exports = AiChat;
