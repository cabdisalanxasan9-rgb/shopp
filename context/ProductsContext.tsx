"use client";

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Product, initialProducts } from '@/lib/products';
import Cookies from 'js-cookie';

const isValidImagePath = (image?: string) => {
    if (!image || typeof image !== 'string') return false;
    return (
        image.startsWith('/images/') ||
        image.startsWith('data:image/') ||
        image.startsWith('http://') ||
        image.startsWith('https://') ||
        image.startsWith('/uploads/')
    );
};

const resolveFallbackImage = () => '/images/veg-tomato.jpg';

const resolveProductImage = (image: string | undefined, fallback = resolveFallbackImage()) => {
    if (isValidImagePath(image)) return image as string;
    return fallback;
};

const dataURLtoBlob = (dataurl: string): Blob => {
    try {
        const arr = dataurl.split(',');
        const mimeMatch = arr[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
    } catch (err) {
        console.error('Failed to parse data URL to blob:', err);
        return new Blob([], { type: 'image/jpeg' });
    }
};

const compressImage = (base64Str: string, maxWidth = 600, maxHeight = 600, quality = 0.75): Promise<string> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        // Register handlers BEFORE setting img.src to prevent race conditions on fast loads/cache
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Could not prepare the product image for storage.'));
                    return;
                }

                ctx.drawImage(img, 0, 0, width, height);
                const compressed = canvas.toDataURL('image/jpeg', quality);
                resolve(compressed);
            } catch (err) {
                reject(err);
            }
        };
        img.onerror = () => {
            reject(new Error('Could not read the selected product image.'));
        };
        img.src = base64Str;
    });
};

// Compress images before storing them with the product in MongoDB.
const uploadImageIfNeeded = async (image: string): Promise<string> => {
    if (!image || !image.startsWith('data:image/')) {
        return resolveProductImage(image);
    }

    return compressImage(image);
};


interface ProductsContextType {
    products: Product[];
    addProduct: (product: Product) => Promise<void>;
    updateProduct: (id: string, product: Partial<Product>) => Promise<void>;
    deleteProduct: (id: string) => Promise<void>;
    getProductById: (id: string) => Product | undefined;
    resetToDefault: () => Promise<void>;
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    isLoading: boolean;
}

const ProductsContext = createContext<ProductsContextType | undefined>(undefined);

export function ProductsProvider({ children }: { children: ReactNode }) {
    const [products, setProducts] = useState<Product[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isLoading, setIsLoading] = useState(true);

    // Load products from MongoDB API on mount
    useEffect(() => {
        const loadProducts = async () => {
            try {
                setIsLoading(true);
                const res = await fetch('/api/products');
                if (res.ok) {
                    const data = await res.json();
                    setProducts(data.map((p: any) => ({
                        ...p,
                        image: resolveProductImage(p.image)
                    })));
                } else {
                    setProducts(initialProducts);
                }
            } catch (err) {
                console.error('Failed to fetch products from DB:', err);
                setProducts(initialProducts);
            } finally {
                setIsLoading(false);
            }
        };

        loadProducts();
    }, []);

    const addProduct = async (product: Product) => {
        try {
            // Upload base64 image if necessary
            const imageUrl = await uploadImageIfNeeded(product.image);

            const token = Cookies.get('token');
            const res = await fetch('/api/products', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...product,
                    image: imageUrl
                })
            });

            if (!res.ok) {
                throw new Error(`Could not save product (HTTP ${res.status}).`);
            }

            const newProduct = await res.json();
            setProducts(prev => [
                { ...newProduct, image: resolveProductImage(newProduct.image) },
                ...prev
            ]);
        } catch (err) {
            console.error('Error in addProduct:', err);
            throw err;
        }
    };

    const updateProduct = async (id: string, updates: Partial<Product>) => {
        try {
            let imageUrl = updates.image;
            if (imageUrl) {
                imageUrl = await uploadImageIfNeeded(imageUrl);
            }

            const token = Cookies.get('token');
            const res = await fetch(`/api/products/${id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...updates,
                    ...(imageUrl ? { image: imageUrl } : {})
                })
            });

            if (!res.ok) {
                throw new Error(`Could not save product changes (HTTP ${res.status}).`);
            }

            const updated = await res.json();
            setProducts(prev =>
                prev.map(p => p.id === id ? { ...updated, image: resolveProductImage(updated.image) } : p)
            );
        } catch (err) {
            console.error('Error in updateProduct:', err);
            throw err;
        }
    };

    const deleteProduct = async (id: string) => {
        try {
            const token = Cookies.get('token');
            const res = await fetch(`/api/products/${id}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (res.ok) {
                setProducts(prev => prev.filter(p => p.id !== id));
            } else {
                console.error('Failed to delete product');
            }
        } catch (err) {
            console.error('Error in deleteProduct:', err);
        }
    };

    const getProductById = (id: string): Product | undefined => {
        return products.find(product => product.id === id);
    };

    const resetToDefault = async () => {
        try {
            setIsLoading(true);
            const token = Cookies.get('token');
            const res = await fetch('/api/products/reset', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const data = await res.json();
                setProducts(data.products.map((p: any) => ({
                    ...p,
                    image: resolveProductImage(p.image)
                })));
            } else {
                console.error('Failed to reset products');
            }
        } catch (err) {
            console.error('Error in resetToDefault:', err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <ProductsContext.Provider value={{
            products,
            addProduct,
            updateProduct,
            deleteProduct,
            getProductById,
            resetToDefault,
            searchQuery,
            setSearchQuery,
            isLoading
        }}>
            {children}
        </ProductsContext.Provider>
    );
}

export function useProducts() {
    const context = useContext(ProductsContext);
    if (context === undefined) {
        throw new Error('useProducts must be used within a ProductsProvider');
    }
    return context;
}
