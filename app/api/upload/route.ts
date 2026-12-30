import { NextRequest, NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { promises as fs } from 'fs';
import path from 'path';
import { findAuthUserById, getBearerToken, verifyToken } from '@/lib/server-auth';

// Config Cloudinary if env variables exist
const hasCloudinary =
    !!(process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET);

if (hasCloudinary) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
    });
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const token = getBearerToken(req.headers.get('Authorization'));
        if (!token) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        let tokenPayload: { id: string };
        try {
            tokenPayload = verifyToken(token);
        } catch {
            return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
        }

        const user = await findAuthUserById(tokenPayload.id);
        const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
        if (!user || !adminEmail || user.email.toLowerCase() !== adminEmail) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const formData = await req.formData();
        const file = formData.get('file');

        if (!(file instanceof File)) {
            return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
        }

        if (!file.type.startsWith('image/')) {
            return NextResponse.json({ error: 'Only image files are allowed' }, { status: 400 });
        }

        if (file.size > 5 * 1024 * 1024) {
            return NextResponse.json({ error: 'Image must be 5 MB or smaller' }, { status: 413 });
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        if (hasCloudinary) {
            // Upload to Cloudinary
            return new Promise<NextResponse>((resolve) => {
                cloudinary.uploader.upload_stream(
                    { folder: 'jannofresh_products' },
                    (error, result) => {
                        if (error) {
                            console.error('Cloudinary upload error:', error);
                            resolve(NextResponse.json({ error: 'Cloudinary upload failed' }, { status: 500 }));
                        } else {
                            resolve(NextResponse.json({
                                url: result?.secure_url,
                                source: 'cloudinary'
                            }));
                        }
                    }
                ).end(buffer);
            });
        } else if (process.env.IMGBB_API_KEY) {
            // Upload to ImgBB
            try {
                const imgbbFormData = new FormData();
                const blob = new Blob([buffer]);
                imgbbFormData.append('image', blob, file.name);

                const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${process.env.IMGBB_API_KEY}`, {
                    method: 'POST',
                    body: imgbbFormData
                });

                if (imgbbRes.ok) {
                    const imgbbData = await imgbbRes.json();
                    return NextResponse.json({
                        url: imgbbData.data.url,
                        source: 'imgbb'
                    });
                } else {
                    const errText = await imgbbRes.text();
                    console.error('ImgBB upload response error:', errText);
                    return NextResponse.json({ error: 'ImgBB upload failed' }, { status: 500 });
                }
            } catch (err: any) {
                console.error('ImgBB upload exception:', err);
                return NextResponse.json({ error: 'ImgBB connection failed' }, { status: 500 });
            }
        } else {
            if (process.env.NODE_ENV === 'production') {
                return NextResponse.json(
                    { error: 'Configure Cloudinary or ImgBB for persistent production image uploads' },
                    { status: 503 }
                );
            }

            const uploadDir = path.join(process.cwd(), 'public', 'uploads');

            // Create directory if it doesn't exist
            try {
                await fs.mkdir(uploadDir, { recursive: true });
            } catch (err) {
                // Ignore if it already exists
            }

            const fileExtension = path.extname(file.name) || '.jpg';
            const uniqueFilename = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}${fileExtension}`;
            const filePath = path.join(uploadDir, uniqueFilename);

            await fs.writeFile(filePath, buffer);
            const localUrl = `/uploads/${uniqueFilename}`;

            return NextResponse.json({
                url: localUrl,
                source: 'local',
                warning: 'Neither Cloudinary nor ImgBB is configured. Images will be stored locally.'
            });
        }
    } catch (error: any) {
        console.error('Upload error:', error);
        return NextResponse.json({ error: error.message || 'Upload failed' }, { status: 500 });
    }
}
