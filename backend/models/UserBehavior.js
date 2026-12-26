import mongoose from "mongoose";

const searchEventSchema = new mongoose.Schema(
  {
    query: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    propertyType: { type: String, trim: true, default: "" },
    status: { type: String, trim: true, default: "" },
    minPrice: { type: Number, default: null },
    maxPrice: { type: Number, default: null },
    bedrooms: { type: Number, default: null },
    amenities: [{ type: String, trim: true }],
    source: {
      type: String,
      enum: ["hero", "listings_filter", "quick_chip", "ai_matchmaker"],
      default: "listings_filter",
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const interactionEventSchema = new mongoose.Schema(
  {
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true },
    action: {
      type: String,
      enum: ["view", "click", "favorite", "inquiry", "visit"],
      required: true,
    },
    dwellSeconds: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userBehaviorSchema = new mongoose.Schema(
  {
    visitorId: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, sparse: true },
    searches: { type: [searchEventSchema], default: [] },
    interactions: { type: [interactionEventSchema], default: [] },
    lastActiveAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

const UserBehavior = mongoose.model("UserBehavior", userBehaviorSchema);
export default UserBehavior;
