import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyD_Q3-gWrfsB60dz0is23ATDaogFdbhPs4",
    authDomain: "quick-mart-pos.firebaseapp.com",
    projectId: "quick-mart-pos",
    storageBucket: "quick-mart-pos.firebasestorage.app",
    messagingSenderId: "1044729923153",
    appId: "1:1044729923153:web:77e4ad7e478c31c3475a70",
    measurementId: "G-NRMQMCYR14"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const analytics = getAnalytics(app);
