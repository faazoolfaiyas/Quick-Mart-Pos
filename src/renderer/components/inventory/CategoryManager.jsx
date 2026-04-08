import React, { useState, useEffect } from 'react';
import { collection, doc, onSnapshot, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { addDocSync, updateDocSync, deleteDocSync } from '../../../db/syncWrapper';
import { db } from '../../../db/firebase';
import { X, Plus, Trash2, Tag, Edit2, Save } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { useToast } from '../../context/ToastContext';

const CategoryManager = ({ isOpen, onClose }) => {
    const { success, error } = useToast();
    const [categories, setCategories] = useState([]);
    const [newCategory, setNewCategory] = useState('');
    const [loading, setLoading] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null); // { id, name }

    useEffect(() => {
        if (!isOpen) return;

        const q = query(collection(db, "categories"), orderBy("createdAt", "desc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setCategories(data);
        });

        return () => unsubscribe();
    }, [isOpen]);

    const handleAddOrUpdate = async (e) => {
        e.preventDefault();
        if (!newCategory.trim()) return;

        setLoading(true);
        try {
            if (editingCategory) {
                // Update existing
                const ref = doc(db, "categories", editingCategory.id);
                await updateDocSync(ref, {
                    name: newCategory.trim(),
                    updatedAt: serverTimestamp()
                });
                success("Category updated successfully");
                setEditingCategory(null);
            } else {
                // Add new
                await addDocSync(collection(db, "categories"), {
                    name: newCategory.trim(),
                    createdAt: serverTimestamp()
                });
                success("Category added successfully");
            }
            setNewCategory('');
        } catch (err) {
            console.error("Error saving category:", err);
            error("Failed to save category");
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (category) => {
        setEditingCategory(category);
        setNewCategory(category.name);
    };

    const handleCancelEdit = () => {
        setEditingCategory(null);
        setNewCategory('');
    };

    const handleDelete = async (id) => {
        if (window.confirm("Delete this category?")) {
            try {
                await deleteDocSync(doc(db, "categories", id));
                success("Category deleted");
            } catch (err) {
                console.error("Error deleting category:", err);
                error("Failed to delete category");
            }
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row max-h-[85vh]">

                {/* Left Side: Form Area */}
                <div className="w-full md:w-1/3 bg-gray-50/80 p-6 md:p-8 flex flex-col border-b md:border-b-0 md:border-r border-gray-100 relative">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                                <div className="p-2.5 bg-purple-100 rounded-xl text-purple-600 shadow-sm">
                                    <Tag size={24} />
                                </div>
                                Categories
                            </h2>
                            <p className="text-sm text-gray-500 mt-2">Manage product collections</p>
                        </div>
                        <button onClick={onClose} className="md:hidden text-gray-400 hover:text-gray-900 transition-colors p-2 bg-white rounded-full shadow-sm">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex-1">
                        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-5">
                                {editingCategory ? 'Edit Category' : 'Add New Category'}
                            </h3>
                            <form onSubmit={handleAddOrUpdate} className="space-y-5">
                                <div className="space-y-1">
                                    <Input
                                        placeholder="Category Name"
                                        value={newCategory}
                                        onChange={(e) => setNewCategory(e.target.value)}
                                        autoFocus
                                        className="h-12"
                                    />
                                </div>
                                <div className="flex gap-2 pt-2">
                                    <Button type="submit" isLoading={loading} disabled={!newCategory.trim()} className="flex-1 h-12 bg-purple-600 hover:bg-purple-700 shadow-md shadow-purple-200 text-sm font-semibold">
                                        {editingCategory ? <Save size={18} className="mr-2" /> : <Plus size={18} className="mr-2" />}
                                        {editingCategory ? 'Save Changes' : 'Create Category'}
                                    </Button>
                                    {editingCategory && (
                                        <Button type="button" variant="secondary" onClick={handleCancelEdit} className="h-12 px-4 shadow-sm border border-gray-200 hover:bg-gray-50">
                                            <X size={18} className="text-gray-500" />
                                        </Button>
                                    )}
                                </div>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Right Side: List Area */}
                <div className="w-full md:w-2/3 flex flex-col bg-[#FDFDFD]">
                    <div className="p-6 md:p-8 border-b border-gray-50 flex justify-between items-center hidden md:flex backdrop-blur-md bg-white/50 sticky top-0 z-10">
                        <h3 className="text-lg font-semibold text-gray-800">Existing Categories</h3>
                        <button onClick={onClose} className="text-gray-400 hover:text-gray-900 transition-colors p-2 bg-gray-50 hover:bg-gray-100 rounded-full">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto flex-1">
                        {categories.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4 py-12">
                                <div className="p-6 bg-gray-50 rounded-full border border-gray-100">
                                    <Tag size={48} className="text-gray-300" />
                                </div>
                                <p className="font-medium text-gray-500">No categories found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {categories.map(cat => (
                                    <div
                                        key={cat.id}
                                        className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-200 group
                                            ${editingCategory?.id === cat.id
                                                ? 'bg-purple-50 border-purple-200 ring-4 ring-purple-50 shadow-sm'
                                                : 'bg-white border-gray-200 hover:border-purple-200 hover:shadow-md hover:-translate-y-0.5'
                                            }
                                        `}
                                    >
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            <div className={`shrink-0 w-2.5 h-2.5 rounded-full ${editingCategory?.id === cat.id ? 'bg-purple-500' : 'bg-gray-300 group-hover:bg-purple-400'} transition-colors`} />
                                            <span className={`font-semibold truncate ${editingCategory?.id === cat.id ? 'text-purple-800' : 'text-gray-700'}`}>
                                                {cat.name}
                                            </span>
                                        </div>
                                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200 translate-x-2 group-hover:translate-x-0 shrink-0">
                                            <button
                                                onClick={() => handleEdit(cat)}
                                                className="text-gray-400 hover:text-blue-600 p-2 hover:bg-blue-50 rounded-xl transition-colors"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(cat.id)}
                                                className="text-gray-400 hover:text-red-600 p-2 hover:bg-red-50 rounded-xl transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CategoryManager;
