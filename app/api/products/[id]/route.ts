import { NextRequest, NextResponse } from 'next/server';
import { connectDB, Product } from '@/lib/mongodb';
import { verifyToken, getBearerToken } from '@/lib/server-auth';

// Allow large base64 image payloads
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function PUT(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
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

        const body = await req.json();
        const { id } = await params;

        const updatedProduct = await Product.findOneAndUpdate(
            { id: id },
            { $set: body },
            { new: true }
        );

        if (!updatedProduct) {
            return NextResponse.json({ error: 'Product not found' }, { status: 404 });
        }

        return NextResponse.json(updatedProduct);
    } catch (error: any) {
        console.error('Failed to update product:', error);
        return NextResponse.json({ error: error.message || 'Failed to update product' }, { status: 500 });
    }
}

export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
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

        const { id } = await params;

        const deletedProduct = await Product.findOneAndDelete({ id: id });

        if (!deletedProduct) {
            return NextResponse.json({ error: 'Product not found' }, { status: 404 });
        }

        return NextResponse.json({ message: 'Product deleted successfully', id });
    } catch (error: any) {
        console.error('Failed to delete product:', error);
        return NextResponse.json({ error: error.message || 'Failed to delete product' }, { status: 500 });
    }
}
