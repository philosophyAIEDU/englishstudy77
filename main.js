import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  doc, 
  deleteDoc, 
  updateDoc, 
  query, 
  orderBy 
} from 'firebase/firestore';

// Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// DOM Elements
const authButton = document.getElementById('authButton');
const userEmailSpan = document.getElementById('userEmail');
const heroSection = document.getElementById('heroSection');
const dashboard = document.getElementById('dashboard');
const wordForm = document.getElementById('wordForm');
const wordInput = document.getElementById('wordInput');
const meaningInput = document.getElementById('meaningInput');
const exampleInput = document.getElementById('exampleInput');
const editWordId = document.getElementById('editWordId');
const submitBtn = document.getElementById('submitBtn');
const cancelBtn = document.getElementById('cancelBtn');
const vocabGrid = document.getElementById('vocabGrid');

let currentUser = null;
let unsubscribeSnapshot = null;

// Auth State Observer
onAuthStateChanged(auth, (user) => {
  if (user) {
    // User is signed in
    currentUser = user;
    userEmailSpan.textContent = user.email;
    userEmailSpan.classList.remove('hidden');
    authButton.textContent = 'Sign Out';
    heroSection.classList.add('hidden');
    dashboard.classList.remove('hidden');
    
    // Load User Data
    loadVocabulary(user.uid);
  } else {
    // User is signed out
    currentUser = null;
    userEmailSpan.textContent = '';
    userEmailSpan.classList.add('hidden');
    authButton.textContent = 'Sign In with Google';
    heroSection.classList.remove('hidden');
    dashboard.classList.add('hidden');
    
    // Unsubscribe from real-time listener if exists
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    vocabGrid.innerHTML = '';
  }
});

// Auth Button Click Handler
authButton.addEventListener('click', async () => {
  if (currentUser) {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  } else {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Error signing in:", error);
      alert("Sign in failed: " + error.message);
    }
  }
});

// Load Vocabulary (Real-time listener)
function loadVocabulary(userId) {
  const wordsRef = collection(db, 'users', userId, 'words');
  const q = query(wordsRef, orderBy('createdAt', 'desc'));

  unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
    vocabGrid.innerHTML = '';
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const id = docSnap.id;
      createVocabCard(id, data);
    });
  }, (error) => {
    console.error("Error fetching words:", error);
  });
}

// Create Vocab Card in DOM
function createVocabCard(id, data) {
  const card = document.createElement('div');
  card.className = 'vocab-card';
  card.innerHTML = `
    <div class="vocab-card-header">
      <div class="vocab-word">${escapeHTML(data.word)}</div>
    </div>
    <div class="vocab-meaning">${escapeHTML(data.meaning)}</div>
    <div class="vocab-example">${data.example ? escapeHTML(data.example) : ''}</div>
    <div class="vocab-actions">
      <button class="btn secondary small edit-btn">Edit</button>
      <button class="btn danger small delete-btn">Delete</button>
    </div>
  `;

  // Attach event listeners to buttons
  const editBtn = card.querySelector('.edit-btn');
  const deleteBtn = card.querySelector('.delete-btn');

  editBtn.addEventListener('click', () => startEdit(id, data));
  deleteBtn.addEventListener('click', () => deleteWord(id));

  vocabGrid.appendChild(card);
}

// Form Submit Handler (Add or Update)
wordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const word = wordInput.value.trim();
  const meaning = meaningInput.value.trim();
  const example = exampleInput.value.trim();
  const id = editWordId.value;

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    if (id) {
      // Update existing
      const docRef = doc(db, 'users', currentUser.uid, 'words', id);
      await updateDoc(docRef, {
        word,
        meaning,
        example,
        updatedAt: new Date()
      });
      resetForm();
    } else {
      // Add new
      const wordsRef = collection(db, 'users', currentUser.uid, 'words');
      await addDoc(wordsRef, {
        word,
        meaning,
        example,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      resetForm();
    }
  } catch (error) {
    console.error("Error saving word:", error);
    alert("Failed to save word.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = id ? 'Update Word' : 'Save Word';
  }
});

// Start Editing
function startEdit(id, data) {
  editWordId.value = id;
  wordInput.value = data.word;
  meaningInput.value = data.meaning;
  exampleInput.value = data.example || '';
  
  submitBtn.textContent = 'Update Word';
  cancelBtn.classList.remove('hidden');
  
  // Scroll to top to see form
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Delete Word
async function deleteWord(id) {
  if (!confirm('Are you sure you want to delete this word?')) return;
  if (!currentUser) return;

  try {
    const docRef = doc(db, 'users', currentUser.uid, 'words', id);
    await deleteDoc(docRef);
  } catch (error) {
    console.error("Error deleting word:", error);
    alert("Failed to delete word.");
  }
}

// Cancel Edit
cancelBtn.addEventListener('click', resetForm);

function resetForm() {
  wordForm.reset();
  editWordId.value = '';
  submitBtn.textContent = 'Save Word';
  cancelBtn.classList.add('hidden');
}

// Utility to prevent XSS
function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag])
  );
}
