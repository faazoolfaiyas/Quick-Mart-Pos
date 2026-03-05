import React, { createContext, useContext, useState, useEffect } from 'react';
import { doc, getDoc, onSnapshot, collection, query, orderBy } from 'firebase/firestore';
import { db } from '../../db/firebase';

const SettingsContext = createContext();

export const useSettings = () => useContext(SettingsContext);

export const SettingsProvider = ({ children }) => {
    const [storeSettings, setStoreSettings] = useState({
        storeName: 'Quick Mart POS',
        address: '',
        phone: '',
        email: '',
        currencySymbol: '$'
    });
    const [stores, setStores] = useState([]);
    const [activeStoreId, setActiveStoreId] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const docRef = doc(db, "settings", "storeProfile");

        // Use onSnapshot to instantly reflect changes across the app when settings are updated
        const unsubscribeProfile = onSnapshot(docRef, (docSnap) => {
            if (docSnap.exists()) {
                setStoreSettings(prev => ({ ...prev, ...docSnap.data() }));
            }
            // We won't set loading to false here; we will wait for stores or just assume quick resolution.
        }, (err) => {
            console.error("Error fetching global settings:", err);
        });

        const storesRef = collection(db, "stores");
        const q = query(storesRef, orderBy("name", "asc"));
        
        const unsubscribeStores = onSnapshot(q, (snapshot) => {
            const storesData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setStores(storesData);
            
            // Auto-select first store if none is selected
            if (storesData.length > 0) {
                setActiveStoreId(prev => prev || storesData[0].id);
            }
            
            setLoading(false);
        }, (err) => {
            console.error("Error fetching stores:", err);
            setLoading(false);
        });

        return () => {
            unsubscribeProfile();
            unsubscribeStores();
        };
    }, []);

    const value = {
        storeSettings,
        currencySymbol: storeSettings.currencySymbol || '$',
        stores,
        activeStoreId,
        setActiveStoreId,
        loading
    };

    return (
        <SettingsContext.Provider value={value}>
            {children}
        </SettingsContext.Provider>
    );
};
