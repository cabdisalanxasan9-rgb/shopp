import { NextRequest, NextResponse } from 'next/server';
import { connectDB, Product } from '@/lib/mongodb';
import { initialProducts } from '@/lib/products';
import { verifyToken, getBearerToken } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        await connectDB();

        // Admin authentication check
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

        // Delete all products
        await Product.deleteMany({});

        // Insert initial products
        await Product.insertMany(initialProducts);

        // Fetch them back
        const products = await Product.find({}).sort({ createdAt: -1 });

        return NextResponse.json({ message: 'Database reset successfully', products });
    } catch (error: any) {
        console.error('Failed to reset products:', error);
        return NextResponse.json({ error: error.message || 'Failed to reset products' }, { status: 500 });
    }
}
