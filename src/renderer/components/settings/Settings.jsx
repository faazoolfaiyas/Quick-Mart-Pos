import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc, collection, addDoc, deleteDoc, updateDoc, onSnapshot, query, orderBy, serverTimestamp, getDocs, collectionGroup } from 'firebase/firestore';
import { addDocSync, updateDocSync, setDocSync, deleteDocSync } from '../../../db/syncWrapper';
import { auth, db } from '../../../db/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { Save, Building, User, Shield, Store, Plus, Edit2, Trash2, X, MapPin, Phone, Mail, Car, Package, History, Activity } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { motion, AnimatePresence } from 'framer-motion';

const Settings = () => {
    const { success, error } = useToast();
    const { storeSettings, stores } = useSettings();
    const [loading, setLoading] = useState(false);

    // Store Profile State
    const [storeProfile, setStoreProfile] = useState(storeSettings);

    // Store Management State
    const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
    const [editingStore, setEditingStore] = useState(null);
    const [storeForm, setStoreForm] = useState({ name: '', address: '', phone: '', email: '' });
    const [storeActionLoading, setStoreActionLoading] = useState(false);
    const [commissionSavingPlatform, setCommissionSavingPlatform] = useState(null);
    const [commissionHistory, setCommissionHistory] = useState([]);
    const [activeSettingsTab, setActiveSettingsTab] = useState('store-profile');
    const [commissionSettings, setCommissionSettings] = useState({
        pickme: { commissionType: 'percentage', value: 15 },
        uber: { commissionType: 'percentage', value: 20 }
    });

    // Real User State
    const [userProfile, setUserProfile] = useState({
        name: '---',
        email: '---',
        role: '---'
    });
    const [isBackingUp, setIsBackingUp] = useState(false);
    const [isTestingConnection, setIsTestingConnection] = useState(false);
    const [backupConfig, setBackupConfig] = useState({
        appScriptUrl: '',
        appScriptToken: '',
        autoDailyEnabled: true
    });

    useEffect(() => {
        if (storeSettings) {
            setStoreProfile(storeSettings);
        }
    }, [storeSettings]);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                try {
                    const userDoc = await getDoc(doc(db, "users", user.uid));
                    if (userDoc.exists()) {
                        const data = userDoc.data();
                        const rawRole = data.role || 'user';
                        setUserProfile({
                            name: data.name || user.displayName || 'No Name',
                            email: data.email || user.email,
                            role: rawRole.charAt(0).toUpperCase() + rawRole.slice(1)
                        });
                    } else {
                        setUserProfile({
                            name: user.displayName || 'User',
                            email: user.email,
                            role: 'User'
                        });
                    }
                } catch (err) {
                    console.error("Error fetching user profile:", err);
                }
            }
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        const unsubscribeBackupConfig = onSnapshot(doc(db, "settings", "backupConfig"), (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setBackupConfig(prev => ({
                    ...prev,
                    appScriptUrl: data.appScriptUrl || '',
                    appScriptToken: data.appScriptToken || '',
                    autoDailyEnabled: data.autoDailyEnabled !== false
                }));
            }
        }, (err) => {
            console.error("Error fetching backup config:", err);
        });

        return () => unsubscribeBackupConfig();
    }, []);

    useEffect(() => {
        const pickmeCommissionDocRef = doc(db, "settings", "commission_pickme");
        const uberCommissionDocRef = doc(db, "settings", "commission_uber");

        const unsubscribePickmeCommission = onSnapshot(pickmeCommissionDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setCommissionSettings((prev) => ({
                    ...prev,
                    pickme: {
                        commissionType: data.commissionType || 'percentage',
                        value: Number(data.value || 0),
                        lastSavedValue: Number(data.value || 0)
                    }
                }));
            }
        }, (err) => {
            console.error("Error fetching PickMe commission settings:", err);
        });

        const unsubscribeUberCommission = onSnapshot(uberCommissionDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setCommissionSettings((prev) => ({
                    ...prev,
                    uber: {
                        commissionType: data.commissionType || 'percentage',
                        value: Number(data.value || 0),
                        lastSavedValue: Number(data.value || 0)
                    }
                }));
            }
        }, (err) => {
            console.error("Error fetching Uber commission settings:", err);
        });

        const historyQuery = query(collection(db, "commissionHistory"), orderBy("updatedAt", "desc"));
        const unsubscribeHistory = onSnapshot(historyQuery, (snapshot) => {
            const historyData = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }));
            setCommissionHistory(historyData);
        }, (err) => {
            console.error("Error fetching commission history:", err);
        });

        return () => {
            unsubscribePickmeCommission();
            unsubscribeUberCommission();
            unsubscribeHistory();
        };
    }, []);

    const handleChange = (e) => {
        const { id, value } = e.target;
        setStoreProfile(prev => ({ ...prev, [id]: value }));
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await setDocSync(doc(db, "settings", "storeProfile"), storeProfile);
            success("Store profile updated successfully");
        } catch (err) {
            console.error("Error saving settings:", err);
            error("Failed to save settings");
        } finally {
            setLoading(false);
        }
    };

    // Store Management Functions
    const handleOpenStoreModal = (store = null) => {
        if (store) {
            setEditingStore(store);
            setStoreForm({ name: store.name || '', address: store.address || '', phone: store.phone || '', email: store.email || '' });
        } else {
            setEditingStore(null);
            setStoreForm({ name: '', address: '', phone: '', email: '' });
        }
        setIsStoreModalOpen(true);
    };

    const handleCloseStoreModal = () => {
        setIsStoreModalOpen(false);
        setEditingStore(null);
        setStoreForm({ name: '', address: '', phone: '', email: '' });
    };

    const handleStoreFormChange = (e) => {
        const { id, value } = e.target;
        setStoreForm(prev => ({ ...prev, [id]: value }));
    };

    const handleSaveStore = async (e) => {
        e.preventDefault();
        setStoreActionLoading(true);
        try {
            if (editingStore) {
                await updateDocSync(doc(db, "stores", editingStore.id), storeForm);
                success("Store updated successfully");
            } else {
                await addDocSync(collection(db, "stores"), storeForm);
                success("Store added successfully");
            }
            handleCloseStoreModal();
        } catch (err) {
            console.error("Error saving store:", err);
            error("Failed to save store");
        } finally {
            setStoreActionLoading(false);
        }
    };

    const handleDeleteStore = async (storeId) => {
        if (window.confirm("Are you sure you want to delete this store? This action cannot be undone.")) {
            try {
                await deleteDocSync(doc(db, "stores", storeId));
                success("Store deleted successfully");
            } catch (err) {
                console.error("Error deleting store:", err);
                error("Failed to delete store");
            }
        }
    };

    const handleCommissionValueChange = (platform, value) => {
        setCommissionSettings((prev) => ({
            ...prev,
            [platform]: {
                ...prev[platform],
                value
            }
        }));
    };

    const handleSaveCommission = async (platform) => {
        if (commissionSavingPlatform) return;

        const numericValue = Number(commissionSettings[platform].value);
        if (Number.isNaN(numericValue) || numericValue < 0) {
            error("Please enter a valid commission value");
            return;
        }

        setCommissionSavingPlatform(platform);
        try {
            const currentValue = Number(commissionSettings[platform].value);
            const previousValue = Number(commissionSettings[platform].lastSavedValue ?? currentValue);
            const nextPlatformSettings = {
                ...commissionSettings[platform],
                value: currentValue
            };

            // Use dedicated per-platform documents so only clicked platform updates backend
            const commissionDocId = platform === 'pickme' ? 'commission_pickme' : 'commission_uber';
            await setDocSync(doc(db, "settings", commissionDocId), nextPlatformSettings, { merge: true });
            await addDocSync(collection(db, "commissionHistory"), {
                platform,
                commissionType: nextPlatformSettings.commissionType,
                previousValue,
                newValue: currentValue,
                updatedBy: userProfile.name || userProfile.email || 'User',
                updatedAt: serverTimestamp()
            });

            setCommissionSettings((prev) => ({
                ...prev,
                [platform]: {
                    ...prev[platform],
                    value: currentValue,
                    lastSavedValue: currentValue
                }
            }));

            success(`${platform === 'pickme' ? 'PickMe' : 'Uber'} commission updated`);
        } catch (err) {
            console.error("Error saving commission:", err);
            error("Failed to save commission settings");
        } finally {
            setCommissionSavingPlatform(null);
        }
    };

    const normalizeForBackup = (value) => {
        if (value === null || value === undefined) return value;
        if (Array.isArray(value)) return value.map(normalizeForBackup);
        if (typeof value === 'object') {
            if (typeof value.toDate === 'function') return value.toDate().toISOString();
            const out = {};
            Object.keys(value).forEach((k) => {
                out[k] = normalizeForBackup(value[k]);
            });
            return out;
        }
        return value;
    };

    const loadCollectionRows = async (collectionName) => {
        const snap = await getDocs(collection(db, collectionName));
        return snap.docs.map(d => ({ id: d.id, ...normalizeForBackup(d.data()) }));
    };

    const loadCollectionGroupRows = async (groupName) => {
        const snap = await getDocs(collectionGroup(db, groupName));
        return snap.docs.map(d => ({
            id: d.id,
            refPath: d.ref.path,
            parentDocId: d.ref.parent.parent?.id || null,
            ...normalizeForBackup(d.data())
        }));
    };

    const buildBackupPayload = async () => {
        const collectionNames = [
            'users',
            'taken_emails',
            'products',
            'categories',
            'sizes',
            'suppliers',
            'orders',
            'settings',
            'held_orders',
            'counters',
            'stores',
            'commissionHistory'
        ];

        const collectionGroupNames = ['Stock_Batches'];

        const collectionsPayload = {};
        for (const name of collectionNames) {
            collectionsPayload[name] = await loadCollectionRows(name);
        }

        const collectionGroupsPayload = {};
        for (const name of collectionGroupNames) {
            collectionGroupsPayload[name] = await loadCollectionGroupRows(name);
        }

        return {
            projectId: 'quick-mart-pos',
            exportedAt: new Date().toISOString(),
            exportedBy: {
                name: userProfile.name || '',
                email: userProfile.email || ''
            },
            collections: collectionsPayload,
            collectionGroups: collectionGroupsPayload
        };
    };

    const buildSyncPayload = async () => {
        const syncSnap = await getDocs(query(collection(db, "sync_queue"), orderBy("timestamp", "asc")));
        return syncSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    };

    const handleSyncBackup = async () => {
        if (isBackingUp) return;
        if (!backupConfig.appScriptUrl.trim()) {
            error('Please set the deployed Apps Script URL first.');
            return;
        }

        setIsBackingUp(true);
        try {
            const operations = await buildSyncPayload();
            if (operations.length === 0) {
                success('Everything is already synced.');
                setIsBackingUp(false);
                return;
            }

            const response = await fetch(backupConfig.appScriptUrl.trim(), {
                method: 'POST',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8'
                },
                body: JSON.stringify({
                    token: backupConfig.appScriptToken.trim() || '',
                    mode: 'sync',
                    payload: operations
                })
            });

            const rawText = await response.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch (e) {
                if (!response.ok) throw new Error(`Backup endpoint responded ${response.status}`);
                throw new Error("Invalid response format.");
            }

            if (!data.ok) throw new Error(data.error || "Unknown error from Apps Script");

            // Delete synced items
            const batchDeletionPromises = operations.map(op => deleteDoc(doc(db, "sync_queue", op.id)));
            await Promise.all(batchDeletionPromises);

            const dateStr = new Date().toISOString().slice(0, 10);
            await setDoc(doc(db, "settings", "backupStatus"), {
                lastSyncDate: dateStr,
                lastSyncAt: serverTimestamp(),
                lastSyncBy: userProfile.name || userProfile.email || 'User',
                status: 'success'
            }, { merge: true });

            success(`${operations.length} updates synced successfully.`);
        } catch (err) {
            console.error('Sync failed:', err);
            error(err.message || 'Failed to sync updates.');
        } finally {
            setIsBackingUp(false);
        }
    };

    const handleSaveBackupConfig = async () => {
        try {
            await setDoc(doc(db, "settings", "backupConfig"), {
                appScriptUrl: backupConfig.appScriptUrl.trim(),
                appScriptToken: backupConfig.appScriptToken.trim(),
                autoDailyEnabled: !!backupConfig.autoDailyEnabled,
                updatedBy: userProfile.name || userProfile.email || 'User',
                updatedAt: serverTimestamp()
            }, { merge: true });
            success('Backup configuration saved.');
        } catch (err) {
            console.error('Failed to save backup config:', err);
            error('Failed to save backup configuration.');
        }
    };

    const handleTestConnection = async () => {
        if (isTestingConnection) return;
        if (!backupConfig.appScriptUrl.trim()) {
            error('Please set the deployed Apps Script URL first.');
            return;
        }

        setIsTestingConnection(true);
        try {
            const response = await fetch(backupConfig.appScriptUrl.trim(), {
                method: 'POST',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8'
                },
                body: JSON.stringify({
                    token: backupConfig.appScriptToken.trim() || '',
                    mode: 'test'
                })
            });

            const rawText = await response.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch (e) {
                if (!response.ok && response.type !== 'opaque') {
                    throw new Error(`Endpoint responded with ${response.status}`);
                }
                throw new Error("Invalid response format. Make sure it is deployed as a Web App (Anyone setting).");
            }

            if (!data.ok) {
                throw new Error(data.error || "Unknown error from Apps Script");
            }
            
            success('Connection successful! Apps Script is reachable.');
        } catch (err) {
            console.error('Connection test failed:', err);
            error(err.message || 'Connection failed.');
        } finally {
            setIsTestingConnection(false);
        }
    };

    const handleRunBackup = async () => {
        if (isBackingUp) return;
        if (!backupConfig.appScriptUrl.trim()) {
            error('Please set the deployed Apps Script URL first.');
            return;
        }

        setIsBackingUp(true);
        try {
            const payload = await buildBackupPayload();
            const response = await fetch(backupConfig.appScriptUrl.trim(), {
                method: 'POST',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8'
                },
                body: JSON.stringify({
                    token: backupConfig.appScriptToken.trim() || '',
                    mode: 'full',
                    payload
                })
            });

            const rawText = await response.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch (e) {
                if (!response.ok) {
                    throw new Error(`Backup endpoint responded ${response.status}`);
                }
                throw new Error("Invalid response format. Make sure it is deployed as a Web App.");
            }

            if (!data.ok) {
                throw new Error(data.error || "Unknown error from Apps Script");
            }

            const dateStr = new Date().toISOString().slice(0, 10);
            await setDoc(doc(db, "settings", "backupStatus"), {
                lastBackupDate: dateStr,
                lastBackupAt: serverTimestamp(),
                lastBackupBy: userProfile.name || userProfile.email || 'User',
                status: 'success'
            }, { merge: true });

            localStorage.setItem('quickmart_last_backup_date', dateStr);
            success('Backup pushed to Apps Script successfully.');
        } catch (err) {
            console.error('Backup failed:', err);
            error(err.message || 'Failed to push backup.');
        } finally {
            setIsBackingUp(false);
        }
    };

    useEffect(() => {
        // Simple once-per-day auto-backup trigger (manual download still required)
        try {
            const last = localStorage.getItem('quickmart_last_backup_date');
            const today = new Date().toISOString().slice(0, 10);
            if (backupConfig.autoDailyEnabled && last !== today) {
                // We only notify; user must click backup to actually download/store file.
                success('Tip: Run Backup in Settings today to sync with Apps Script.');
            }
        } catch (e) {
            // ignore
        }
    }, [backupConfig.autoDailyEnabled]);

    return (
        <div className="h-full overflow-y-auto pr-2 max-w-6xl mx-auto pb-10">
            <header className="mb-6">
                <h1 className="text-2xl font-bold text-gray-800">Settings</h1>
                <p className="text-gray-500">Manage your store preferences and account</p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
                <aside className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 lg:sticky lg:top-4">
                    <nav className="space-y-2">
                        <button
                            onClick={() => setActiveSettingsTab('store-profile')}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeSettingsTab === 'store-profile' ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                            Store Profile
                        </button>
                        <button
                            onClick={() => setActiveSettingsTab('account')}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeSettingsTab === 'account' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                            Your Account
                        </button>
                        <button
                            onClick={() => setActiveSettingsTab('stores')}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeSettingsTab === 'stores' ? 'bg-orange-100 text-orange-700' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                            Store Branches
                        </button>
                        <button
                            onClick={() => setActiveSettingsTab('commission')}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeSettingsTab === 'commission' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                            Commission Management
                        </button>
                        <button
                            onClick={() => setActiveSettingsTab('backup')}
                            className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors ${activeSettingsTab === 'backup' ? 'bg-gray-200 text-gray-800' : 'text-gray-600 hover:bg-gray-100'}`}
                        >
                            Backup
                        </button>
                    </nav>
                </aside>

                <section className="space-y-8">
            {/* Store Profile Section */}
            {activeSettingsTab === 'store-profile' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center gap-3">
                    <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                        <Building size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-800">Store Profile</h2>
                </div>

                <form onSubmit={handleSave} className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input
                            id="storeName"
                            label="Store Name"
                            value={storeProfile.storeName}
                            onChange={handleChange}
                            required
                        />
                        <Input
                            id="currencySymbol"
                            label="Currency Symbol"
                            value={storeProfile.currencySymbol}
                            onChange={handleChange}
                            placeholder="$"
                        />
                        <div className="md:col-span-2">
                            <Input
                                id="address"
                                label="Address"
                                value={storeProfile.address}
                                onChange={handleChange}
                            />
                        </div>
                        <Input
                            id="phone"
                            label="Phone Number"
                            value={storeProfile.phone}
                            onChange={handleChange}
                        />
                        <Input
                            id="email"
                            label="Store Email"
                            type="email"
                            value={storeProfile.email}
                            onChange={handleChange}
                        />
                    </div>

                    <div className="flex justify-end pt-4">
                        <Button type="submit" isLoading={loading}>
                            <Save size={18} className="mr-2" />
                            Save Changes
                        </Button>
                    </div>
                </form>
            </div>
            )}

            {/* User Profile Section (Read Only for now) */}
            {activeSettingsTab === 'account' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center gap-3">
                    <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                        <User size={20} />
                    </div>
                    <h2 className="text-lg font-bold text-gray-800">Your Account</h2>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Name</label>
                        <p className="font-semibold text-gray-800 mt-1">{userProfile.name}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Email</label>
                        <p className="font-semibold text-gray-800 mt-1">{userProfile.email}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center gap-3">
                        <div className="p-2 bg-green-100 text-green-600 rounded-full">
                            <Shield size={16} />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Role</label>
                            <p className="font-semibold text-gray-800">{userProfile.role}</p>
                        </div>
                    </div>
                </div>
            </div>
            )}

            {/* Store Branches Section */}
            {activeSettingsTab === 'stores' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-orange-100 text-orange-600 rounded-lg">
                            <Store size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">Store Branches</h2>
                            <p className="text-xs text-gray-500">Manage multiple physical locations</p>
                        </div>
                    </div>
                    <Button onClick={() => handleOpenStoreModal()} className="bg-orange-500 hover:bg-orange-600">
                        <Plus size={18} className="mr-2" /> Add Store
                    </Button>
                </div>

                <div className="p-6">
                    {stores && stores.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <AnimatePresence>
                                {stores.map((store, index) => (
                                    <motion.div
                                        key={store.id}
                                        initial={{ opacity: 0, y: 16 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        transition={{ duration: 0.2, delay: index * 0.05 }}
                                        className="border border-gray-200 rounded-xl p-4 flex flex-col hover:shadow-lg hover:border-orange-200 transition-all duration-200 relative group bg-white"
                                    >
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="p-2 bg-orange-100 rounded-lg text-orange-600 shrink-0">
                                                <Store size={18} />
                                            </div>
                                            {/* Actions — visible on hover */}
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => handleOpenStoreModal(store)}
                                                    className="p-1.5 bg-white hover:bg-blue-50 hover:text-blue-600 text-gray-500 rounded-lg shadow-sm border border-gray-200 transition-colors"
                                                >
                                                    <Edit2 size={13} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteStore(store.id)}
                                                    className="p-1.5 bg-white hover:bg-red-50 hover:text-red-600 text-gray-500 rounded-lg shadow-sm border border-gray-200 transition-colors"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        </div>

                                        <h3 className="font-bold text-gray-800 text-base leading-tight mb-1">{store.name}</h3>
                                        <div className="flex items-start gap-1.5 text-xs text-gray-500 mb-1">
                                            <MapPin size={12} className="mt-0.5 shrink-0 text-gray-400" />
                                            <span className="line-clamp-2 leading-tight">{store.address || 'No address set'}</span>
                                        </div>

                                        <div className="mt-auto pt-3 border-t border-gray-50 flex flex-col gap-1">
                                            {store.phone && (
                                                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                                    <Phone size={11} className="text-gray-400 shrink-0" />
                                                    <span>{store.phone}</span>
                                                </div>
                                            )}
                                            {store.email && (
                                                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                                    <Mail size={11} className="text-gray-400 shrink-0" />
                                                    <span className="truncate">{store.email}</span>
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    ) : (
                        <div className="text-center py-10 bg-gray-50 border border-dashed border-gray-200 rounded-xl">
                            <Store size={40} className="mx-auto text-gray-300 mb-3" />
                            <p className="text-gray-500 font-medium">No stores added yet</p>
                            <p className="text-sm text-gray-400 mt-1">Add your first branch to start mapping orders to locations.</p>
                        </div>
                    )}
                </div>
            </div>
            )}

            {/* Commission Settings Section */}
            {activeSettingsTab === 'commission' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center gap-3">
                    <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
                        <History size={20} />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-gray-800">Commission Management</h2>
                        <p className="text-xs text-gray-500">Manage PickMe and Uber commission rates</p>
                    </div>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="border border-blue-100 rounded-xl p-4 bg-blue-50/40">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                                    <Car size={16} />
                                </div>
                                <h3 className="font-semibold text-gray-800">PickMe</h3>
                            </div>
                            <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-1 rounded-full">Percentage</span>
                        </div>
                        <Input
                            id="pickmeCommission"
                            label="Commission (%)"
                            type="number"
                            min={0}
                            step="0.01"
                            value={commissionSettings.pickme.value}
                            onChange={(e) => handleCommissionValueChange('pickme', e.target.value)}
                        />
                        <div className="flex justify-end mt-3">
                            <Button
                                onClick={() => handleSaveCommission('pickme')}
                                isLoading={commissionSavingPlatform === 'pickme'}
                                disabled={Boolean(commissionSavingPlatform) && commissionSavingPlatform !== 'pickme'}
                                className="bg-blue-600 hover:bg-blue-700"
                            >
                                <Save size={16} className="mr-2" />
                                Save PickMe
                            </Button>
                        </div>
                    </div>

                    <div className="border border-emerald-100 rounded-xl p-4 bg-emerald-50/40">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-emerald-100 rounded-lg text-emerald-600">
                                    <Package size={16} />
                                </div>
                                <h3 className="font-semibold text-gray-800">Uber</h3>
                            </div>
                            <span className="text-xs font-medium text-emerald-700 bg-emerald-100 px-2 py-1 rounded-full">Percentage</span>
                        </div>
                        <Input
                            id="uberCommission"
                            label="Commission (%)"
                            type="number"
                            min={0}
                            step="0.01"
                            value={commissionSettings.uber.value}
                            onChange={(e) => handleCommissionValueChange('uber', e.target.value)}
                        />
                        <div className="flex justify-end mt-3">
                            <Button
                                onClick={() => handleSaveCommission('uber')}
                                isLoading={commissionSavingPlatform === 'uber'}
                                disabled={Boolean(commissionSavingPlatform) && commissionSavingPlatform !== 'uber'}
                                className="bg-emerald-600 hover:bg-emerald-700"
                            >
                                <Save size={16} className="mr-2" />
                                Save Uber
                            </Button>
                        </div>
                    </div>
                </div>

                <div className="px-6 pb-6">
                    <div className="border border-gray-100 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                            <h3 className="font-semibold text-gray-800 text-sm">Commission Update History</h3>
                        </div>
                        <div className="max-h-72 overflow-y-auto">
                            {commissionHistory.length === 0 ? (
                                <p className="p-4 text-sm text-gray-500">No commission updates yet.</p>
                            ) : (
                                commissionHistory.map((entry) => (
                                    <div key={entry.id} className="px-4 py-3 border-b last:border-b-0 border-gray-100 flex items-center justify-between gap-4">
                                        <div>
                                            <p className="font-medium text-sm text-gray-800">{entry.platform === 'pickme' ? 'PickMe' : 'Uber'} commission updated</p>
                                            <p className="text-xs text-gray-500">By {entry.updatedBy || 'User'}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-semibold text-gray-800">{Number(entry.previousValue || 0).toFixed(2)}% -{">"} {Number(entry.newValue || 0).toFixed(2)}%</p>
                                            <p className="text-xs text-gray-500">
                                                {entry.updatedAt?.toDate ? entry.updatedAt.toDate().toLocaleString() : '-'}
                                            </p>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
            )}

            {/* Backup Section */}
            {activeSettingsTab === 'backup' && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-6 border-b border-gray-50 bg-gray-50/50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-100 text-gray-700 rounded-lg">
                            <History size={18} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-800">Data Backup</h2>
                            <p className="text-xs text-gray-500">Push all collections + collection groups to your Apps Script endpoint for Google Sheets updates.</p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button onClick={handleSyncBackup} isLoading={isBackingUp} className="bg-purple-600 hover:bg-purple-700 text-white shadow-md shadow-purple-200">
                            <Save size={16} className="mr-2" />
                            Sync Updates
                        </Button>
                        <Button onClick={handleRunBackup} isLoading={isBackingUp} variant="secondary" className="bg-gray-100 hover:bg-gray-200 border-none shadow-sm">
                            Run Full Backup
                        </Button>
                    </div>
                </div>
                <div className="p-6 space-y-4">
                    <Input
                        id="appScriptUrl"
                        label="Apps Script Web App URL"
                        type="password"
                        hideToggle={true}
                        value={backupConfig.appScriptUrl}
                        onChange={(e) => setBackupConfig(prev => ({ ...prev, appScriptUrl: e.target.value }))}
                        placeholder="••••••••••••••"
                    />
                    <Input
                        id="appScriptToken"
                        label="Apps Script Token (optional but recommended)"
                        type="password"
                        hideToggle={true}
                        value={backupConfig.appScriptToken}
                        onChange={(e) => setBackupConfig(prev => ({ ...prev, appScriptToken: e.target.value }))}
                        placeholder="••••••••••••••"
                    />
                    <div className="flex items-center justify-between bg-gray-50 border border-gray-100 rounded-xl px-4 py-3">
                        <div>
                            <p className="text-sm font-medium text-gray-800">Daily reminder enabled</p>
                            <p className="text-xs text-gray-500">Shows reminder if backup is not run today.</p>
                        </div>
                        <input
                            type="checkbox"
                            checked={backupConfig.autoDailyEnabled}
                            onChange={(e) => setBackupConfig(prev => ({ ...prev, autoDailyEnabled: e.target.checked }))}
                        />
                    </div>
                    <div className="flex justify-end gap-3">
                        <Button type="button" variant="secondary" onClick={handleTestConnection} isLoading={isTestingConnection}>
                            <Activity size={16} className="mr-2" />
                            Test Connection
                        </Button>
                        <Button onClick={handleSaveBackupConfig} className="bg-blue-600 hover:bg-blue-700">
                            <Save size={16} className="mr-2" />
                            Save Backup Config
                        </Button>
                    </div>
                    <div className="text-xs text-gray-500 space-y-1">
                        <p>Backup mode is upsert: data is sent with IDs so Apps Script can update changed rows and append new ones.</p>
                        <p>Included collections: users, taken_emails, products, categories, sizes, suppliers, orders, settings, held_orders, counters, stores, commissionHistory.</p>
                        <p>Included collection groups: Stock_Batches.</p>
                    </div>
                </div>
            </div>
            )}
                </section>
            </div>

            {/* Store Form Modal */}
            {isStoreModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <Store size={20} className="text-orange-500" />
                                {editingStore ? 'Edit Store' : 'Add New Store'}
                            </h3>
                            <button onClick={handleCloseStoreModal} className="text-gray-400 hover:text-gray-600">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveStore} className="p-5 space-y-4">
                            <Input
                                id="name"
                                label="Store Name"
                                value={storeForm.name}
                                onChange={handleStoreFormChange}
                                required
                                autoFocus
                            />
                            <Input
                                id="address"
                                label="Address"
                                value={storeForm.address}
                                onChange={handleStoreFormChange}
                            />
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    id="phone"
                                    label="Phone Number"
                                    value={storeForm.phone}
                                    onChange={handleStoreFormChange}
                                />
                                <Input
                                    id="email"
                                    label="Email"
                                    type="email"
                                    value={storeForm.email}
                                    onChange={handleStoreFormChange}
                                />
                            </div>

                            <div className="pt-4 flex justify-end gap-3 border-t border-gray-100 mt-6">
                                <Button type="button" variant="secondary" onClick={handleCloseStoreModal}>Cancel</Button>
                                <Button type="submit" isLoading={storeActionLoading} className="bg-orange-500 hover:bg-orange-600">
                                    {editingStore ? 'Save Changes' : 'Create Store'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="text-center text-sm text-gray-400 pt-8">
                Quick Mart POS v1.0.0 • Built with Electron & Firebase
            </div>
        </div>
    );
};

export default Settings;
