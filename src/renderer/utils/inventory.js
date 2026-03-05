import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../db/firebase';

/**
 * Generates a unique stock ID for a new batch of a product.
 * Format: [ProductID]-[YYMMDD]-[SequentialCounter] (e.g., PROD1-260222-001)
 *
 * @param {string} productID - The Firestore document ID of the master product.
 * @returns {Promise<string>} - The generated Stock ID.
 */
export const generateStockID = async (productID) => {
    // 1. Get current date in YYMMDD format
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const dateStr = `${yy}${mm}${dd}`;

    // Calculate start and end of today for Firestore query
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    try {
        // 2. Query Stock_Batches subcollection for entries made today
        const batchesRef = collection(db, 'products', productID, 'Stock_Batches');
        const q = query(
            batchesRef,
            where('createdAt', '>=', startOfDay),
            where('createdAt', '<', endOfDay)
        );

        const snapshot = await getDocs(q);
        const countToday = snapshot.size;

        // 3. Sequence number (001, 002, etc.)
        const sequence = String(countToday + 1).padStart(3, '0');

        // Note: productID can be long (Firestore auto-id), we'll truncate it visually or leave it full
        // Using a short substring of the Product ID to keep the stock ID scannable and manageable
        const shortProductId = productID.substring(0, 5).toUpperCase();

        return `${shortProductId}-${dateStr}-${sequence}`;
    } catch (error) {
        console.error("Error generating stock ID:", error);
        throw new Error("Failed to generate stock ID");
    }
};
