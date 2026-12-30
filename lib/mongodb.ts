import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/JannoFresh';

let cached = (global as any).mongoose;

if (!cached) {
    cached = (global as any).mongoose = { conn: null, promise: null };
}

export async function connectDB() {
    if (cached.conn) {
        return cached.conn;
    }

    if (!cached.promise) {
        cached.promise = mongoose.connect(MONGODB_URI).then((m) => m);
    }

    cached.conn = await cached.promise;
    return cached.conn;
}

// User Schema
const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Name is required'],
        trim: true,
        minlength: [2, 'Name must be at least 2 characters'],
        maxlength: [50, 'Name cannot exceed 50 characters'],
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [6, 'Password must be at least 6 characters'],
        select: false,
    },
    avatar: { type: String, default: '' },
    phone: { type: String, trim: true, default: '' },
    createdAt: { type: Date, default: Date.now },
});

export const User = mongoose.models.User || mongoose.model('User', userSchema);

// Product Schema — image can be a URL path OR a base64 string stored directly in MongoDB
const productSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    categoryId: { type: String, required: true },
    title: { type: String, required: true },
    price: { type: Number, required: true },
    unit: { type: String, required: true },
    image: { type: String, required: true },   // Can be '/images/...' path OR 'data:image/...' base64
    isFavorite: { type: Boolean, default: false },
    description: { type: String },
    tags: [{ type: String }],
    features: [{
        icon: { type: String },
        label: { type: String },
        value: { type: String }
    }],
    highlights: [{ type: String }],
    benefits: [{
        title: { type: String },
        description: { type: String },
        icon: { type: String }
    }],
    createdAt: { type: Date, default: Date.now }
});

export const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
