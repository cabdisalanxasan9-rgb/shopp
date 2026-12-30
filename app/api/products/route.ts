import { NextRequest, NextResponse } from 'next/server';
import { connectDB, Product } from '@/lib/mongodb';
import { initialProducts } from '@/lib/products';
import { verifyToken, getBearerToken } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

// Allow large base64 image payloads
export const maxDuration = 30;
export const fetchCache = 'force-no-store';

export async function GET() {
    try {
        await connectDB();

        let products = await Product.find({}).sort({ createdAt: -1 });

        // Seed initial products if database is empty
        if (products.length === 0) {
            await Product.insertMany(initialProducts);
            products = await Product.find({}).sort({ createdAt: -1 });
        }

        return NextResponse.json(products);
    } catch (error: any) {
        console.error('Failed to fetch products:', error);
        return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        await connectDB();

        // Optional: Admin authentication check
        const authHeader = req.headers.get('Authorization');
        const token = getBearerToken(authHeader);
        if (!token) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        try {
            verifyToken(token);
        } catch {
            return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
        }

        const body = await req.json();

        // Generate a new id if not provided
        const productData = {
            ...body,
            id: body.id || `p${Date.now()}`
        };

        const newProduct = new Product(productData);
        await newProduct.save();

        return NextResponse.json(newProduct, { status: 201 });
    } catch (error: any) {
        console.error('Failed to create product:', error);
        return NextResponse.json({ error: error.message || 'Failed to create product' }, { status: 500 });
    }
}
