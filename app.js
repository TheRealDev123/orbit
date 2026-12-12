import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  updateDoc,
  where,
  collection,
  limit,
  runTransaction,
  writeBatch
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyB7YLjqwqiuSRXiVeV_QW5ORt6UJzhyHk0",
  authDomain: "orbit-chating.firebaseapp.com",
  projectId: "orbit-chating",
  messagingSenderId: "134702568888",
  appId: "1:134702568888:web:beeaa8c2e4dee203b2ab4d",
  measurementId: "G-L12LW5VKD0"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const DEFAULT_AVATAR = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iIzExMjI0MCIvPjxjaXJjbGUgY3g9IjUwIiBjeT0iMzUiIHI9IjE4IiBmaWxsPSIjM0I4MkY2Ii8+PHBhdGggZD0iTTE1IDEwMGMwLTIwIDE1LTM1IDM1LTM1czM1IDE1IDM1IDM1IiBmaWxsPSIjM0I4MkY2Ii8+PC9zdmc+";

function compressImageToBase64(file, maxWidth, quality) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Choose a valid image file and try again."));
      return;
    }

    const fileReader = new FileReader();
    fileReader.onerror = () => reject(new Error("The image could not be read. Choose another photo and try again."));
    fileReader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("The image could not be opened. Choose another photo and try again."));
      image.onload = () => {
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("This browser could not process the image. Try another browser or photo."));
          return;
        }

        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let base64Image;
        try {
          base64Image = canvas.toDataURL("image/jpeg", quality);
        } catch (error) {
          reject(new Error("This image could not be compressed. Choose another photo and try again."));
          return;
        }

        if (!base64Image.startsWith("data:image/jpeg;base64,")) {
          reject(new Error("This image could not be converted to JPEG. Choose another photo and try again."));
          return;
        }
        if (base64Image.length >= 700000) {
          const sizeError = new Error("This image is still too large after compression. Choose a smaller photo or crop it, then try again.");
          sizeError.code = "image-too-large";
          reject(sizeError);
          return;
        }

        resolve(base64Image);
      };
      image.src = fileReader.result;
    };
    fileReader.readAsDataURL(file);
  });
}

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
document.querySelector("#profile-card-photo").src = DEFAULT_AVATAR;
profilePhotoPreview.src = DEFAULT_AVATAR;

let signedInUser = null;
let currentProfile = null;
let pendingOutgoingUids = new Set();
let pendingIncomingRequests = [];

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
    "username-taken": "That username is already taken. Try another one.",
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

      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        passwordInput.value
      );

      try {
        // Check existing profiles after authentication, then reserve the username atomically.
        const usernameSearch = query(
          collection(db, "users"),
          where("username", "==", username)
        );
        const matchingUsers = await getDocs(usernameSearch);
        if (!matchingUsers.empty) {
          const usernameError = new Error("That username is already taken. Try another one.");
          usernameError.code = "username-taken";
          throw usernameError;
        }

        const newProfile = {
          uid: credential.user.uid,
          displayName,
          username,
          bio: "",
          photoURL: DEFAULT_AVATAR,
          friends: []
        };

        await runTransaction(db, async (transaction) => {
          const usernameClaimRef = doc(db, "usernames", username);
          const usernameClaim = await transaction.get(usernameClaimRef);
          if (usernameClaim.exists()) {
            const usernameError = new Error("That username is already taken. Try another one.");
            usernameError.code = "username-taken";
            throw usernameError;
          }
          transaction.set(usernameClaimRef, { uid: credential.user.uid });
          transaction.set(doc(db, "users", credential.user.uid), newProfile);
        });

        await loadProfile(credential.user);
        await loadFeed(credential.user);
        await loadFriendsTab(credential.user);
      } catch (profileError) {
        try {
          await deleteUser(credential.user);
        } catch (deleteError) {
          await signOut(auth);
        }
        throw new Error(profileError.code === "username-taken"
          ? profileError.message
          : `Your account was created, but Orbit could not save your profile. ${friendlyAuthError(profileError)}`);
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
    // Posts use authorId to identify the person who created them.
    const ownPostsQuery = query(collection(db, "posts"), where("authorId", "==", user.uid));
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

let feedLoadSequence = 0;

function timestampMillis(timestamp) {
  if (timestamp && typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (timestamp && typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
  if (timestamp instanceof Date) return timestamp.getTime();
  return timestamp ? new Date(timestamp).getTime() || 0 : 0;
}

function makeFeedPost(post) {
  const article = document.createElement("article");
  article.className = "post-card";

  const author = document.createElement("div");
  author.className = "post-author";
  const avatar = document.createElement("img");
  avatar.className = "avatar";
  avatar.src = post.authorPhoto || DEFAULT_AVATAR;
  avatar.alt = "";
  avatar.onerror = () => { avatar.src = DEFAULT_AVATAR; };

  const authorDetails = document.createElement("div");
  const authorName = document.createElement("h2");
  authorName.textContent = post.authorName || "Orbit member";
  const postTime = document.createElement("p");
  const milliseconds = timestampMillis(post.createdAt);
  postTime.textContent = milliseconds
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(milliseconds))
    : "Just now";
  authorDetails.append(authorName, postTime);
  author.append(avatar, authorDetails);

  const image = document.createElement("img");
  image.className = "post-photo";
  image.src = post.imageUrl || "";
  image.alt = post.caption ? `Post photo: ${post.caption}` : "Post photo";
  image.loading = "lazy";

  const caption = document.createElement("p");
  caption.className = "caption";
  const captionAuthor = document.createElement("strong");
  captionAuthor.textContent = post.authorName || "Orbit member";
  caption.append(captionAuthor, document.createTextNode(` ${post.caption || ""}`));

  const actions = document.createElement("div");
  actions.className = "post-actions";
  const likes = Array.isArray(post.likes) ? post.likes : [];
  const hasLiked = signedInUser ? likes.includes(signedInUser.uid) : false;
  const likeButton = document.createElement("button");
  likeButton.className = `action-button like-button${hasLiked ? " is-liked" : ""}`;
  likeButton.type = "button";
  likeButton.setAttribute("aria-pressed", String(hasLiked));
  likeButton.innerHTML = `${hasLiked ? "♥" : "♡"} <span>${hasLiked ? "Liked" : "Like"}</span>`;
  likeButton.addEventListener("click", () => {
    const isLiked = likeButton.getAttribute("aria-pressed") === "true";
    likeButton.setAttribute("aria-pressed", String(!isLiked));
    likeButton.classList.toggle("is-liked", !isLiked);
    likeButton.innerHTML = `${isLiked ? "♡" : "♥"} <span>${isLiked ? "Like" : "Liked"}</span>`;
  });

  const commentButton = document.createElement("button");
  commentButton.className = "action-button comment-button";
  commentButton.type = "button";
  commentButton.innerHTML = '▢ <span>Comment</span>';
  commentButton.addEventListener("click", () => {
    commentButton.querySelector("span").textContent = "Comments soon";
  });
  actions.append(likeButton, commentButton);
  article.append(author, image, caption, actions);
  return article;
}

async function loadFeed(user = signedInUser) {
  if (!user) return;
  const sequence = ++feedLoadSequence;
  const feedList = document.querySelector("#feed-list");
  feedList.innerHTML = '<p class="feed-empty-message">Loading your friends’ posts…</p>';

  try {
    const profileSnapshot = await getDoc(doc(db, "users", user.uid));
    if (sequence !== feedLoadSequence || signedInUser?.uid !== user.uid) return;
    if (profileSnapshot.exists()) currentProfile = { ...currentProfile, ...profileSnapshot.data() };

    const friendUids = Array.isArray(currentProfile?.friends) ? currentProfile.friends : [];
    const allowedUids = [...new Set([user.uid, ...friendUids].filter((uid) => typeof uid === "string" && uid.length > 0))];
    const uidChunks = [];
    for (let index = 0; index < allowedUids.length; index += 30) {
      uidChunks.push(allowedUids.slice(index, index + 30));
    }

    const postSnapshots = await Promise.all(uidChunks.map((uidChunk) => {
      const friendsPostsQuery = query(
        collection(db, "posts"),
        where("authorId", "in", uidChunk),
        orderBy("createdAt", "desc")
      );
      return getDocs(friendsPostsQuery);
    }));

    if (sequence !== feedLoadSequence || signedInUser?.uid !== user.uid) return;

    const uniquePosts = new Map();
    postSnapshots.forEach((snapshot) => {
      snapshot.docs.forEach((postDocument) => {
        uniquePosts.set(postDocument.id, { ...postDocument.data(), id: postDocument.id });
      });
    });
    const posts = [...uniquePosts.values()]
      .sort((first, second) => timestampMillis(second.createdAt) - timestampMillis(first.createdAt));

    feedList.replaceChildren();
    if (posts.length === 0) {
      feedList.innerHTML = '<p class="feed-empty-message">Your circle is quiet for now. Add friends or share your first post to get things started.</p>';
      return;
    }

    posts.forEach((post) => feedList.append(makeFeedPost(post)));
  } catch (error) {
    console.error("Could not load friends-only feed:", error);
    if (sequence !== feedLoadSequence || signedInUser?.uid !== user.uid) return;
    feedList.innerHTML = '<p class="feed-empty-message">Your feed could not be loaded. Check your Firestore rules and try again.</p>';
  }
}

function makeFriendRow(profile, actionButton) {
  const row = document.createElement("article");
  row.className = "friend-row";

  const avatar = document.createElement("img");
  avatar.className = "friend-avatar";
  avatar.src = profile.photoURL || DEFAULT_AVATAR;
  avatar.alt = "";
  avatar.onerror = () => { avatar.src = DEFAULT_AVATAR; };

  const details = document.createElement("div");
  details.className = "friend-person-details";
  const name = document.createElement("h3");
  name.textContent = profile.displayName || "Orbit member";
  const username = document.createElement("p");
  username.textContent = profile.username ? `@${profile.username}` : "";
  details.append(name, username);
  row.append(avatar, details);
  if (actionButton) row.append(actionButton);
  return row;
}

async function getUserProfile(uid) {
  const userSnapshot = await getDoc(doc(db, "users", uid));
  return userSnapshot.exists() ? userSnapshot.data() : { uid, displayName: "Orbit member" };
}

async function loadFriendsTab(user = signedInUser) {
  if (!user) return;
  const incomingList = document.querySelector("#incoming-requests-list");
  const friendsList = document.querySelector("#your-friends-list");
  incomingList.innerHTML = '<p class="friend-empty-message">Loading requests…</p>';
  friendsList.innerHTML = '<p class="friend-empty-message">Loading friends…</p>';

  try {
    const [incomingSnapshot, outgoingSnapshot] = await Promise.all([
      getDocs(query(
        collection(db, "friendRequests"),
        where("toUid", "==", user.uid),
        where("status", "==", "pending")
      )),
      getDocs(query(
        collection(db, "friendRequests"),
        where("fromUid", "==", user.uid),
        where("status", "==", "pending")
      ))
    ]);

    pendingIncomingRequests = incomingSnapshot.docs.map((requestDocument) => ({
      id: requestDocument.id,
      ...requestDocument.data()
    }));
    pendingOutgoingUids = new Set(outgoingSnapshot.docs.map((requestDocument) => requestDocument.data().toUid));

    const myFriends = Array.isArray(currentProfile?.friends) ? currentProfile.friends : [];
    const visibleRequests = pendingIncomingRequests.filter((request) => !myFriends.includes(request.fromUid));
    document.querySelector("#incoming-request-count").textContent = visibleRequests.length;
    document.querySelector("#your-friend-count").textContent = myFriends.length;

    incomingList.replaceChildren();
    if (visibleRequests.length === 0) {
      incomingList.innerHTML = '<p class="friend-empty-message">No incoming requests right now.</p>';
    } else {
      const requestProfiles = await Promise.all(visibleRequests.map((request) => getUserProfile(request.fromUid)));
      visibleRequests.forEach((request, index) => {
        const acceptButton = document.createElement("button");
        acceptButton.className = "primary-button friend-action-button";
        acceptButton.type = "button";
        acceptButton.textContent = "Accept";
        acceptButton.addEventListener("click", () => acceptFriendRequest(request));

        const declineButton = document.createElement("button");
        declineButton.className = "secondary-button friend-action-button";
        declineButton.type = "button";
        declineButton.textContent = "Decline";
        declineButton.addEventListener("click", () => declineFriendRequest(request));

        const actions = document.createElement("div");
        actions.className = "friend-row-actions";
        actions.append(acceptButton, declineButton);
        incomingList.append(makeFriendRow(requestProfiles[index], actions));
      });
    }

    friendsList.replaceChildren();
    if (myFriends.length === 0) {
      friendsList.innerHTML = '<p class="friend-empty-message">Your friends will appear here after you connect.</p>';
    } else {
      const friendProfiles = await Promise.all(myFriends.map((friendUid) => getUserProfile(friendUid)));
      myFriends.forEach((friendUid, index) => {
        const removeButton = document.createElement("button");
        removeButton.className = "secondary-button friend-action-button remove-friend-button";
        removeButton.type = "button";
        removeButton.textContent = "Remove";
        removeButton.setAttribute("aria-label", `Remove ${friendProfiles[index].displayName || "friend"}`);
        removeButton.addEventListener("click", () => removeFriend(friendUid));
        friendsList.append(makeFriendRow(friendProfiles[index], removeButton));
      });
    }
  } catch (error) {
    console.error("Could not load friends:", error);
    incomingList.innerHTML = '<p class="friend-empty-message">Requests could not be loaded. Check your Firestore rules and try again.</p>';
    friendsList.innerHTML = '<p class="friend-empty-message">Friends could not be loaded. Check your Firestore rules and try again.</p>';
  }
}

async function searchUsers(searchText) {
  const resultArea = document.querySelector("#friend-search-results");
  const feedback = document.querySelector("#friend-search-feedback");
  resultArea.replaceChildren();
  const usernameStart = searchText.trim().replace(/^@/, "").toLowerCase();
  if (!usernameStart) {
    feedback.textContent = "Enter a username to search.";
    return;
  }

  feedback.textContent = "Searching…";
  try {
    const usersQuery = query(
      collection(db, "users"),
      where("username", ">=", usernameStart),
      where("username", "<=", `${usernameStart}\uf8ff`),
      limit(15)
    );
    const userSnapshot = await getDocs(usersQuery);
    const results = userSnapshot.docs
      .map((userDocument) => ({ uid: userDocument.id, ...userDocument.data() }))
      .filter((profile) => profile.uid !== signedInUser.uid);

    if (results.length === 0) {
      feedback.textContent = `No users found for @${usernameStart}.`;
      return;
    }

    feedback.textContent = `${results.length} ${results.length === 1 ? "person" : "people"} found.`;
    const myFriends = Array.isArray(currentProfile?.friends) ? currentProfile.friends : [];
    results.forEach((profile) => {
      const isFriend = myFriends.includes(profile.uid) || (Array.isArray(profile.friends) && profile.friends.includes(signedInUser.uid));
      const hasOutgoingRequest = pendingOutgoingUids.has(profile.uid);
      const hasIncomingRequest = pendingIncomingRequests.some((request) => request.fromUid === profile.uid);
      let action = null;
      let statusText = "";

      if (isFriend) {
        statusText = "Already friends";
      } else if (hasOutgoingRequest) {
        statusText = "Request pending";
      } else if (hasIncomingRequest) {
        statusText = "They sent you a request";
      } else {
        action = document.createElement("button");
        action.className = "primary-button friend-action-button";
        action.type = "button";
        action.textContent = "Send Friend Request";
        action.addEventListener("click", () => sendFriendRequest(profile));
      }

      const row = makeFriendRow(profile, action);
      if (statusText) {
        const status = document.createElement("span");
        status.className = "friend-status";
        status.textContent = statusText;
        row.append(status);
      }
      resultArea.append(row);
    });
  } catch (error) {
    console.error("Could not search users:", error);
    feedback.textContent = "Search could not be completed. Check your Firestore rules and try again.";
  }
}

async function sendFriendRequest(profile) {
  if (!signedInUser || pendingOutgoingUids.has(profile.uid)) return;
  const friends = Array.isArray(currentProfile?.friends) ? currentProfile.friends : [];
  if (friends.includes(profile.uid)) return;

  pendingOutgoingUids.add(profile.uid);
  try {
    const requestId = `${signedInUser.uid}__${profile.uid}`;
    await setDoc(doc(db, "friendRequests", requestId), {
      fromUid: signedInUser.uid,
      toUid: profile.uid,
      status: "pending"
    });
    await searchUsers(document.querySelector("#friend-search-input").value);
    await loadFriendsTab();
  } catch (error) {
    pendingOutgoingUids.delete(profile.uid);
    console.error("Could not send friend request:", error);
    document.querySelector("#friend-search-feedback").textContent = "Could not send the request. Check your Firestore rules and try again.";
  }
}

async function acceptFriendRequest(request) {
  if (!signedInUser) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", signedInUser.uid), { friends: arrayUnion(request.fromUid) });
    batch.update(doc(db, "users", request.fromUid), { friends: arrayUnion(signedInUser.uid) });
    batch.update(doc(db, "friendRequests", request.id), { status: "accepted" });
    await batch.commit();

    const friends = new Set(Array.isArray(currentProfile?.friends) ? currentProfile.friends : []);
    friends.add(request.fromUid);
    currentProfile = { ...currentProfile, friends: [...friends] };
    document.querySelector("#profile-friend-count").textContent = currentProfile.friends.length;
    await loadFriendsTab();
    await loadFeed();
  } catch (error) {
    console.error("Could not accept friend request:", error);
    document.querySelector("#incoming-requests-list").insertAdjacentHTML("afterbegin", '<p class="friend-inline-error">Could not accept that request. Check your Firestore rules and try again.</p>');
  }
}

async function declineFriendRequest(request) {
  try {
    await updateDoc(doc(db, "friendRequests", request.id), { status: "declined" });
    await loadFriendsTab();
  } catch (error) {
    console.error("Could not decline friend request:", error);
    document.querySelector("#incoming-requests-list").insertAdjacentHTML("afterbegin", '<p class="friend-inline-error">Could not decline that request. Please try again.</p>');
  }
}

async function removeFriend(friendUid) {
  if (!signedInUser) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", signedInUser.uid), { friends: arrayRemove(friendUid) });
    batch.update(doc(db, "users", friendUid), { friends: arrayRemove(signedInUser.uid) });
    await batch.commit();

    currentProfile = {
      ...currentProfile,
      friends: (Array.isArray(currentProfile?.friends) ? currentProfile.friends : []).filter((uid) => uid !== friendUid)
    };
    document.querySelector("#profile-friend-count").textContent = currentProfile.friends.length;
    await loadFriendsTab();
    await loadFeed();
  } catch (error) {
    console.error("Could not remove friend:", error);
    document.querySelector("#your-friends-list").insertAdjacentHTML("afterbegin", '<p class="friend-inline-error">Could not remove this friend. Check your Firestore rules and try again.</p>');
  }
}

document.querySelector("#friend-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  searchUsers(document.querySelector("#friend-search-input").value);
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    feedLoadSequence += 1;
    signedInUser = null;
    currentProfile = null;
    pendingOutgoingUids = new Set();
    pendingIncomingRequests = [];
    appShell.hidden = true;
    authScreen.hidden = false;
    return;
  }

  signedInUser = user;
  authScreen.hidden = true;
  appShell.hidden = false;

  try {
    await loadProfile(user);
    await loadFeed(user);
    await loadFriendsTab(user);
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
      updates.photoURL = await compressImageToBase64(photoFile, 250, 0.7);
    }

    await setDoc(doc(db, "users", signedInUser.uid), updates, { merge: true });
    currentProfile = { ...currentProfile, ...updates };
    document.querySelector("#profile-display-name").textContent = currentProfile.displayName;
    document.querySelector("#profile-bio").textContent = currentProfile.bio;
    if (currentProfile.photoURL) document.querySelector("#profile-card-photo").src = currentProfile.photoURL;
    profileDialog.close();
  } catch (error) {
    console.error("Could not save the Orbit profile:", error);
    editProfileMessage.textContent = error.message || "Could not save your profile. Check your Firestore rules and try again.";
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
  tab.addEventListener("click", () => {
    showSection(tab.dataset.section);
    if (tab.dataset.section === "friends") loadFriendsTab();
    if (tab.dataset.section === "feed") loadFeed();
  });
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

const postForm = document.querySelector("#post-form");
const postPhotoInput = document.querySelector("#post-photo-input");
const postPhotoPreview = document.querySelector("#post-photo-preview");
const sharePostButton = document.querySelector("#share-post-button");
const postMessage = document.querySelector("#post-message");
let postPhotoPreviewUrl = "";

postPhotoInput.addEventListener("change", () => {
  const photo = postPhotoInput.files[0];
  postMessage.classList.remove("is-error");
  if (!photo) {
    postPhotoPreview.hidden = true;
    postPhotoPreview.removeAttribute("src");
    return;
  }

  if (!photo.type.startsWith("image/")) {
    postPhotoInput.value = "";
    postPhotoPreview.hidden = true;
    postMessage.textContent = "Choose an image file to create your post.";
    postMessage.classList.add("is-error");
    return;
  }
  if (photo.size > 10 * 1024 * 1024) {
    postPhotoInput.value = "";
    postPhotoPreview.hidden = true;
    postMessage.textContent = "Choose a photo smaller than 10 MB.";
    postMessage.classList.add("is-error");
    return;
  }

  if (postPhotoPreviewUrl) URL.revokeObjectURL(postPhotoPreviewUrl);
  postPhotoPreviewUrl = URL.createObjectURL(photo);
  postPhotoPreview.src = postPhotoPreviewUrl;
  postPhotoPreview.hidden = false;
  postMessage.textContent = "Photo preview ready. Add a caption and share when you’re ready.";
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  postMessage.classList.remove("is-error");

  const photo = postPhotoInput.files[0];
  if (!signedInUser || !currentProfile) {
    postMessage.textContent = "Your account is still loading. Please try again in a moment.";
    postMessage.classList.add("is-error");
    return;
  }
  if (!photo) {
    postMessage.textContent = "Choose a photo before sharing your post.";
    postMessage.classList.add("is-error");
    return;
  }

  sharePostButton.disabled = true;
  sharePostButton.textContent = "Compressing…";
  sharePostButton.setAttribute("aria-busy", "true");
  postMessage.textContent = "Compressing your photo…";

  try {
    const imageUrl = await compressImageToBase64(photo, 800, 0.7);

    sharePostButton.textContent = "Saving…";
    postMessage.textContent = "Saving your post…";
    await addDoc(collection(db, "posts"), {
      authorId: signedInUser.uid,
      authorName: currentProfile.displayName || "Orbit member",
      authorUsername: currentProfile.username || "",
      authorPhoto: currentProfile.photoURL || DEFAULT_AVATAR,
      imageUrl,
      caption: document.querySelector("#post-caption").value.trim(),
      createdAt: serverTimestamp(),
      likes: []
    });

    postForm.reset();
    postPhotoPreview.hidden = true;
    postPhotoPreview.removeAttribute("src");
    if (postPhotoPreviewUrl) URL.revokeObjectURL(postPhotoPreviewUrl);
    postPhotoPreviewUrl = "";
    postMessage.textContent = "Your post was shared.";
    await loadOwnPosts(signedInUser);
    await loadFeed(signedInUser);
    showSection("feed");
  } catch (error) {
    console.error("Could not share post:", error);
    postMessage.textContent = error.code === "image-too-large"
      ? error.message
      : error.code === "permission-denied"
        ? "Firestore blocked this post. Check your Firestore rules and try again."
        : error.message || "Could not share your post. Please check your connection and try again.";
    postMessage.classList.add("is-error");
  } finally {
    sharePostButton.disabled = false;
    sharePostButton.textContent = "Share Post";
    sharePostButton.removeAttribute("aria-busy");
  }
});

setAuthMode("login");
