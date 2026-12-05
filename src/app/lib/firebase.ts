import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBzJsoF_gjttf-ks8uIwkJK5jJsBClcWAM",
  authDomain: "nhif-pro.firebaseapp.com",
  projectId: "nhif-pro",
  storageBucket: "nhif-pro.firebasestorage.app",
  messagingSenderId: "697718369314",
  appId: "1:697718369314:web:1583e607d3e3272b4bee7b"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);