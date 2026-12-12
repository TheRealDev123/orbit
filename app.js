import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  collection
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import {
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytes
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-storage.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyB7YLjqwqiuSRXiVeV_QW5ORt6UJzhyHk0",
  authDomain: "orbit-chating.firebaseapp.com",
  projectId: "orbit-chating",
  storageBucket: "orbit-chating.firebasestorage.app",
  messagingSenderId: "134702568888",
  appId: "1:134702568888:web:beeaa8c2e4dee203b2ab4d",
  measurementId: "G-L12LW5VKD0"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&h=240&q=80";

const authScreen = document.querySelector("#auth-screen");
const appShell = document.querySelector("#app-shell");
const authForm = document.querySelector("#auth-form");
const authError = document.querySelector("#auth-error");
const authTitle = document.querySelector("#auth-title");
const authIntro = document.querySelector("#auth-intro");
const authSubmit = document.querySelector("#auth-submit");
const authSwitch = document.querySelector("#auth-switch");
const authSwitchPrompt = document.querySelector("#auth-switch-prompt");
const displayNameField = document.querySelector("#display-name-field");
const usernameField = document.querySelector("#username-field");
const displayNameInput = document.querySelector("#display-name");
const usernameInput = document.querySelector("#username");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const signOutButton = document.querySelector("#sign-out-button");
const profileDialog = document.querySelector("#edit-profile-dialog");
const editProfileForm = document.querySelector("#edit-profile-form");
const profilePhotoInput = document.querySelector("#profile-photo-input");
const profilePhotoPreview = document.querySelector("#profile-photo-preview");
const editProfileMessage = document.querySelector("#edit-profile-message");
const saveProfileButton = document.querySelector("#save-profile-button");

let signedInUser = null;
let currentProfile = null;

let authMode = "login";

function setAuthMode(mode) {
  authMode = mode;
  const isSignUp = mode === "signup";

  authTitle.textContent = isSignUp ? "Create your Orbit" : "Welcome back";
  authIntro.textContent = isSignUp
    ? "Make an account to connect with your friends."
    : "Sign in to see what your friends are sharing.";
  authSubmit.textContent = isSignUp ? "Create account" : "Sign in";
  authSwitchPrompt.textContent = isSignUp ? "Already have an account?" : "New to Orbit?";
  authSwitch.textContent = isSignUp ? "Sign in" : "Create an account";
  displayNameField.hidden = !isSignUp;
  usernameField.hidden = !isSignUp;
  displayNameInput.required = isSignUp;
  usernameInput.required = isSignUp;
  passwordInput.autocomplete = isSignUp ? "new-password" : "current-password";
  authError.textContent = "";
}

function friendlyAuthError(error) {
  const messages = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-not-found": "No account was found for that email.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account already uses that email. Try signing in.",
    "auth/weak-password": "Choose a password with at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Wait a little, then try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "permission-denied": "Firebase blocked this request. Check your Firestore rules."
  };

  return messages[error.code] || error.message || "Something went wrong. Please try again.";
}

authSwitch.addEventListener("click", () => {
  setAuthMode(authMode === "login" ? "signup" : "login");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";
  authSubmit.disabled = true;

  try {
    if (authMode === "signup") {
      const displayName = displayNameInput.value.trim();
      const username = usernameInput.value.trim().toLowerCase();
      const email = emailInput.value.trim();

      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        throw new Error("Username must be 3–20 characters and use only letters, numbers, or underscores.");
      }

      // Check that the username is not already in the users collection.
      const usernameSearch = query(
        collection(db, "users"),
        where("username", "==", username)
      );
      const matchingUsers = await getDocs(usernameSearch);
      if (!matchingUsers.empty) {
        throw new Error("That username is already taken. Try another one.");
      }

      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        passwordInput.value
      );

      try {
        await setDoc(doc(db, "users", credential.user.uid), {
          uid: credential.user.uid,
          displayName,
          username,
          bio: "",
          photoURL: DEFAULT_AVATAR,
          friends: []
        });
      } catch (profileError) {
        await signOut(auth);
        throw new Error(`Your account was created, but Orbit could not save your profile. ${friendlyAuthError(profileError)}`);
      }
    } else {
      await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
    }
  } catch (error) {
    authError.textContent = friendlyAuthError(error);
  } finally {
    authSubmit.disabled = false;
  }
});

async function loadProfile(user) {
  const profileSnapshot = await getDoc(doc(db, "users", user.uid));
  currentProfile = profileSnapshot.exists() ? profileSnapshot.data() : {};

  document.querySelector("#profile-display-name").textContent = currentProfile.displayName || "Your Orbit";
  document.querySelector("#profile-username").textContent = currentProfile.username ? `@${currentProfile.username}` : "@username";
  document.querySelector("#profile-card-photo").src = currentProfile.photoURL || DEFAULT_AVATAR;
  document.querySelector("#profile-bio").textContent = currentProfile.bio || "";
  document.querySelector("#profile-friend-count").textContent = Array.isArray(currentProfile.friends)
    ? currentProfile.friends.length
    : 0;
  document.querySelector("#edit-display-name").value = currentProfile.displayName || "";
  document.querySelector("#edit-bio").value = currentProfile.bio || "";
  await loadOwnPosts(user);
}

function postDate(post) {
  const timestamp = post.createdAt || post.timestamp;
  if (timestamp && typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp) return new Date(timestamp);
  return new Date(0);
}

async function loadOwnPosts(user) {
  const grid = document.querySelector("#profile-post-grid");
  grid.innerHTML = '<p class="profile-empty-message">Loading your posts…</p>';

  try {
    // Posts use uid to identify the person who created them.
    const ownPostsQuery = query(collection(db, "posts"), where("uid", "==", user.uid));
    const postSnapshot = await getDocs(ownPostsQuery);
    const posts = postSnapshot.docs.map((postDocument) => ({
      id: postDocument.id,
      ...postDocument.data()
    }));

    posts.sort((first, second) => postDate(second) - postDate(first));
    document.querySelector("#profile-post-count").textContent = posts.length;

    if (posts.length === 0) {
      grid.innerHTML = '<p class="profile-empty-message">Your posts will appear here when you share your first moment.</p>';
      return;
    }

    grid.replaceChildren();
    posts.forEach((post) => {
      const photoURL = post.photoURL || post.imageURL || post.imageUrl || post.image || "";
      const tile = document.createElement("div");
      tile.className = photoURL ? "profile-post-tile" : "profile-post-tile no-photo";

      if (photoURL) {
        const photo = document.createElement("img");
        photo.src = photoURL;
        photo.alt = post.caption ? `Post: ${post.caption}` : "Your post";
        photo.loading = "lazy";
        tile.append(photo);
      } else {
        tile.textContent = post.caption || "Your post";
      }
      grid.append(tile);
    });
  } catch (error) {
    console.error("Could not load your posts:", error);
    document.querySelector("#profile-post-count").textContent = "—";
    grid.innerHTML = '<p class="profile-empty-message">Your posts could not be loaded. Check your Firestore rules and try again.</p>';
  }
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    signedInUser = null;
    currentProfile = null;
    appShell.hidden = true;
    authScreen.hidden = false;
    return;
  }

  signedInUser = user;
  authScreen.hidden = true;
  appShell.hidden = false;

  try {
    await loadProfile(user);
  } catch (error) {
    console.error("Could not load the Orbit profile:", error);
    document.querySelector("#profile-post-grid").innerHTML = '<p class="profile-empty-message">Profile details could not be loaded. Check your Firestore rules and try again.</p>';
  }
});

function openEditProfile() {
  if (!currentProfile) return;
  editProfileMessage.textContent = "";
  editProfileMessage.classList.remove("is-error");
  document.querySelector("#edit-display-name").value = currentProfile.displayName || "";
  document.querySelector("#edit-bio").value = currentProfile.bio || "";
  profilePhotoInput.value = "";
  profilePhotoPreview.src = currentProfile.photoURL || DEFAULT_AVATAR;
  profileDialog.showModal();
}

document.querySelector("#edit-profile-button").addEventListener("click", openEditProfile);
document.querySelector("#close-edit-profile").addEventListener("click", () => profileDialog.close());
document.querySelector("#cancel-edit-profile").addEventListener("click", () => profileDialog.close());

profilePhotoInput.addEventListener("change", () => {
  const file = profilePhotoInput.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    editProfileMessage.textContent = "Choose an image file for your profile photo.";
    editProfileMessage.classList.add("is-error");
    profilePhotoInput.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    editProfileMessage.textContent = "Choose a photo smaller than 5 MB.";
    editProfileMessage.classList.add("is-error");
    profilePhotoInput.value = "";
    return;
  }
  editProfileMessage.textContent = "";
  editProfileMessage.classList.remove("is-error");
  profilePhotoPreview.src = URL.createObjectURL(file);
});

editProfileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!signedInUser) return;

  saveProfileButton.disabled = true;
  editProfileMessage.textContent = "Saving your profile…";
  editProfileMessage.classList.remove("is-error");

  try {
    const displayName = document.querySelector("#edit-display-name").value.trim();
    const bio = document.querySelector("#edit-bio").value.trim();
    if (!displayName) throw new Error("Please enter a display name.");

    const updates = { displayName, bio };
    const photoFile = profilePhotoInput.files[0];
    if (photoFile) {
      const extension = photoFile.name.split(".").pop().replace(/[^a-zA-Z0-9]/g, "") || "jpg";
      const photoPath = `profilePhotos/${signedInUser.uid}/${Date.now()}.${extension}`;
      const photoObject = storageRef(storage, photoPath);
      await uploadBytes(photoObject, photoFile, { contentType: photoFile.type });
      updates.photoURL = await getDownloadURL(photoObject);
    }

    await setDoc(doc(db, "users", signedInUser.uid), updates, { merge: true });
    currentProfile = { ...currentProfile, ...updates };
    document.querySelector("#profile-display-name").textContent = currentProfile.displayName;
    document.querySelector("#profile-bio").textContent = currentProfile.bio;
    if (currentProfile.photoURL) document.querySelector("#profile-card-photo").src = currentProfile.photoURL;
    profileDialog.close();
  } catch (error) {
    console.error("Could not save the Orbit profile:", error);
    editProfileMessage.textContent = error.code === "storage/unauthorized"
      ? "Photo upload was blocked. Check your Firebase Storage rules."
      : error.message || "Could not save your profile. Please try again.";
    editProfileMessage.classList.add("is-error");
  } finally {
    saveProfileButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    setAuthMode("login");
    showSection("feed");
  } catch (error) {
    authError.textContent = friendlyAuthError(error);
  }
});

const sections = document.querySelectorAll(".page-section");
const tabs = document.querySelectorAll(".nav-tab");
const newPostButton = document.querySelector("#new-post-button");

function showSection(sectionName) {
  sections.forEach((section) => {
    section.hidden = section.id !== `${sectionName}-section`;
  });

  tabs.forEach((tab) => {
    const isActive = tab.dataset.section === sectionName;
    tab.classList.toggle("is-active", isActive);
    if (isActive) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => showSection(tab.dataset.section));
});

newPostButton.addEventListener("click", () => showSection("post"));

document.querySelectorAll(".like-button").forEach((button) => {
  button.addEventListener("click", () => {
    const isLiked = button.getAttribute("aria-pressed") === "true";
    button.setAttribute("aria-pressed", String(!isLiked));
    button.classList.toggle("is-liked", !isLiked);
    button.innerHTML = `${isLiked ? "♡" : "♥"} <span>${isLiked ? "Like" : "Liked"}</span>`;
  });
});

document.querySelectorAll(".comment-button").forEach((button) => {
  button.addEventListener("click", () => {
    button.querySelector("span").textContent = "Comments soon";
  });
});

document.querySelector("#post-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const caption = document.querySelector("#post-caption");
  const message = document.querySelector("#post-message");
  message.textContent = caption.value.trim()
    ? "This sample post is ready to share."
    : "Add a caption to start your post.";
});

setAuthMode("login");
