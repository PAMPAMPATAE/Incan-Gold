import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD9tuaLz6j1_IdiNQjlo4rgl-HEVh71u1U",
  authDomain: "incan-gold-ff14f.firebaseapp.com",
  projectId: "incan-gold-ff14f",
  storageBucket: "incan-gold-ff14f.firebasestorage.app",
  messagingSenderId: "177173592505",
  appId: "1:177173592505:web:24739009259d26507dde68"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db, doc, setDoc, getDoc, updateDoc, onSnapshot };