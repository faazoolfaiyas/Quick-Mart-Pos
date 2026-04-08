import { writeBatch, doc } from 'firebase/firestore';

export const addDocSync = async (collectionRef, data) => {
    const db = collectionRef.firestore;
    const batch = writeBatch(db);
    const newDocRef = doc(collectionRef);
    
    batch.set(newDocRef, data);

    const syncRef = doc(db, 'sync_queue', `${Date.now()}_CREATE_${newDocRef.id}`);
    batch.set(syncRef, {
        action: 'CREATE',
        path: newDocRef.path,
        docId: newDocRef.id,
        data: data,
        timestamp: Date.now()
    });

    await batch.commit();
    return newDocRef;
};

export const setDocSync = async (docRef, data, options) => {
    const db = docRef.firestore;
    const batch = writeBatch(db);
    
    batch.set(docRef, data, options);

    const syncRef = doc(db, 'sync_queue', `${Date.now()}_UPDATE_${docRef.id}`);
    batch.set(syncRef, {
        action: 'UPDATE',
        path: docRef.path,
        docId: docRef.id,
        data: data, 
        timestamp: Date.now()
    });

    await batch.commit();
};

export const updateDocSync = async (docRef, data) => {
    const db = docRef.firestore;
    const batch = writeBatch(db);
    
    batch.update(docRef, data);

    const syncRef = doc(db, 'sync_queue', `${Date.now()}_UPDATE_${docRef.id}`);
    batch.set(syncRef, {
        action: 'UPDATE',
        path: docRef.path,
        docId: docRef.id,
        data: data,
        timestamp: Date.now()
    });

    await batch.commit();
};

export const deleteDocSync = async (docRef) => {
    const db = docRef.firestore;
    const batch = writeBatch(db);
    
    batch.delete(docRef);

    const syncRef = doc(db, 'sync_queue', `${Date.now()}_DELETE_${docRef.id}`);
    batch.set(syncRef, {
        action: 'DELETE',
        path: docRef.path,
        docId: docRef.id,
        data: null,
        timestamp: Date.now()
    });

    await batch.commit();
};
