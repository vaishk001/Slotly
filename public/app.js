// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyC3Q0pxLdBHY_rdENdwgckBRs5XIrFbCQk",
  authDomain: "slotly-b721.firebaseapp.com",
  databaseURL: "https://slotly-b721-default-rtdb.firebaseio.com",
  projectId: "slotly-b721",
  storageBucket: "slotly-b721.firebasestorage.app",
  messagingSenderId: "770168780996",
  appId: "1:770168780996:web:f94b5c29c128c69b0b7191"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
let messaging = null;

// Try to initialize messaging
try {
  messaging = firebase.messaging();
  messaging.vapidKey = "BEkySrzr6ACHo4QFfY7cJF6mob2_DxxhnWVdJhQQ9mjMQN6Jcw3kOVDbjLMa6qQtAW7s7kAwL6AbYZeGN3VdQGs";
} catch (error) {
  console.warn("Messaging not supported:", error);
}

// ==================== STATE MANAGEMENT ====================
let currentUser = null;
let userProfile = null;
let activeGroupId = null;
let userGroups = [];

// ==================== DOM ELEMENTS ====================
const authScreen = document.getElementById('authScreen');
const mainApp = document.getElementById('mainApp');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');

// Check if user is already logged in on page load
const currentUserFromAuth = auth.currentUser;
if (currentUserFromAuth) {
  // User is logged in, show main app immediately
  authScreen.classList.add('hidden');
  mainApp.classList.remove('hidden');
} else {
  // No user, show auth screen
  authScreen.classList.remove('hidden');
  mainApp.classList.add('hidden');
}

// ==================== AUTH STATE ====================
auth.onAuthStateChanged(async (user) => {
  if (user) {
    // Ensure main app is visible
    authScreen.classList.add('hidden');
    mainApp.classList.remove('hidden');
    
    currentUser = user;
    await loadUserProfile(user.uid);
    await loadUserGroups();
  } else {
    currentUser = null;
    userProfile = null;
    activeGroupId = null;
    showAuthScreen();
  }
});

async function loadUserProfile(uid) {
  const snapshot = await db.ref(`users/${uid}`).once('value');
  userProfile = snapshot.val();
  
  if (!userProfile) {
    userProfile = {
      uid: uid,
      email: currentUser.email,
      username: currentUser.email.split('@')[0],
      displayName: '',
      createdAt: Date.now(),
      ownedGroups: {},
      joinedGroups: {}
    };
    await db.ref(`users/${uid}`).set(userProfile);
  }
  
  updateProfileUI();
  
  // Request notification permission
  await requestNotificationPermission();
  
  // Set up notification listener
  setupNotificationListener();
}

async function requestNotificationPermission() {
  try {
    // Check if notifications are supported
    if (!('Notification' in window)) {
      console.log('This browser does not support notifications');
      return;
    }
    
    // Request permission if not already granted or denied
    if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        showToast('Notifications enabled! 🔔', 'success');
        // Show a test notification
        new Notification('Slotly Notifications Active', {
          body: 'You will now receive real-time updates when slots are taken or released.',
          icon: '/icon-192.png',
          tag: 'slotly-welcome'
        });
      } else if (permission === 'denied') {
        showToast('Notifications blocked. Enable them in browser settings.', 'danger');
      }
    } else if (Notification.permission === 'granted') {
      console.log('Notifications already enabled');
    }
  } catch (error) {
    console.error('Notification permission error:', error);
  }
}

function setupNotificationListener() {
  if (!currentUser) return;
  
  // Listen for new notifications
  const notifRef = db.ref(`notifications/${currentUser.uid}`);
  notifRef.on('child_added', async (snapshot) => {
    const notification = snapshot.val();
    
    // Consider notifications recent for up to 5 minutes to avoid missing due to background throttling
    const isRecent = (Date.now() - notification.timestamp) < 5 * 60 * 1000;
    
    if (isRecent && !notification.read) {
      // Always show browser notification if permission granted (even if tab is active)
      if (Notification.permission === 'granted') {
        const browserNotif = new Notification(notification.title, {
          body: notification.body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: 'slotly-' + snapshot.key,
          requireInteraction: false,
          silent: false
        });
        
        // Auto-close notification after 5 seconds
        setTimeout(() => browserNotif.close(), 5000);
        
        // Focus tab when notification is clicked
        browserNotif.onclick = function() {
          window.focus();
          this.close();
        };
      }
      
      // Also show in-app toast to provide feedback when user returns
      showToast(notification.body, 'success');
      
      // Mark as read
      await db.ref(`notifications/${currentUser.uid}/${snapshot.key}/read`).set(true);
    }
  });
}

async function loadUserGroups() {
  // Set up real-time listeners for user's owned and joined groups
  setupGroupListeners();
}

let refreshTimeout = null;
function setupGroupListeners() {
  if (!currentUser) return;
  
  const debouncedRefresh = () => {
    // Clear any pending refresh
    if (refreshTimeout) {
      clearTimeout(refreshTimeout);
    }
    // Schedule a refresh after a short delay to batch updates
    refreshTimeout = setTimeout(async () => {
      await refreshUserGroups();
      refreshTimeout = null;
    }, 100);
  };
  
  // Listen to ownedGroups changes
  db.ref(`users/${currentUser.uid}/ownedGroups`).on('value', async (snapshot) => {
    const ownedGroups = snapshot.val() || {};
    userProfile.ownedGroups = ownedGroups;
    debouncedRefresh();
  });
  
  // Listen to joinedGroups changes
  db.ref(`users/${currentUser.uid}/joinedGroups`).on('value', async (snapshot) => {
    const joinedGroups = snapshot.val() || {};
    userProfile.joinedGroups = joinedGroups;
    debouncedRefresh();
  });
}

async function refreshUserGroups() {
  const newGroups = [];
  const loadedGroupIds = new Set();
  
  console.log('Refreshing groups...', {
    ownedGroups: userProfile.ownedGroups,
    joinedGroups: userProfile.joinedGroups
  });
  
  // Load owned groups
  if (userProfile.ownedGroups) {
    for (const groupId of Object.keys(userProfile.ownedGroups)) {
      if (loadedGroupIds.has(groupId)) {
        console.warn('Skipping duplicate owned group:', groupId);
        continue;
      }
      
      // If this group is also in joinedGroups, remove it (owner shouldn't be in joinedGroups)
      if (userProfile.joinedGroups && userProfile.joinedGroups[groupId]) {
        console.log('Removing owned group from joinedGroups:', groupId);
        await db.ref(`users/${currentUser.uid}/joinedGroups/${groupId}`).remove();
        delete userProfile.joinedGroups[groupId];
      }
      
      try {
        const snapshot = await db.ref(`groups/${groupId}`).once('value');
        if (snapshot.exists()) {
          newGroups.push({ id: groupId, ...snapshot.val(), role: 'owner' });
          loadedGroupIds.add(groupId);
        } else {
          // Group was deleted, remove from user profile
          await db.ref(`users/${currentUser.uid}/ownedGroups/${groupId}`).remove();
          delete userProfile.ownedGroups[groupId];
        }
      } catch (error) {
        // Permission denied or other error, group likely deleted
        console.warn(`Could not load owned group ${groupId}:`, error.message);
        await db.ref(`users/${currentUser.uid}/ownedGroups/${groupId}`).remove();
        if (userProfile.ownedGroups) {
          delete userProfile.ownedGroups[groupId];
        }
      }
    }
  }
  
  // Load joined groups (skip if already loaded as owner)
  if (userProfile.joinedGroups) {
    for (const groupId of Object.keys(userProfile.joinedGroups)) {
      // Skip if already loaded as owner
      if (loadedGroupIds.has(groupId)) {
        console.log('Skipping duplicate joined group (already loaded as owner):', groupId);
        continue;
      }
      
      try {
        const snapshot = await db.ref(`groups/${groupId}`).once('value');
        if (snapshot.exists()) {
          newGroups.push({ id: groupId, ...snapshot.val(), role: 'member' });
          loadedGroupIds.add(groupId);
        } else {
          // Group was deleted, remove from user profile
          await db.ref(`users/${currentUser.uid}/joinedGroups/${groupId}`).remove();
          delete userProfile.joinedGroups[groupId];
        }
      } catch (error) {
        // Permission denied or other error, group likely deleted
        console.warn(`Could not load joined group ${groupId}:`, error.message);
        await db.ref(`users/${currentUser.uid}/joinedGroups/${groupId}`).remove();
        if (userProfile.joinedGroups) {
          delete userProfile.joinedGroups[groupId];
        }
      }
    }
  }
  
  // Update userGroups only after all groups are loaded
  userGroups = newGroups;
  console.log('Groups loaded:', userGroups.length, userGroups.map(g => ({ id: g.id, name: g.name, role: g.role })));
  
  // Check if active group still exists
  if (activeGroupId && !userGroups.find(g => g.id === activeGroupId)) {
    activeGroupId = null;
    localStorage.removeItem('slotly_activeGroup');
  }
  
  // Set active group
  const lastGroup = localStorage.getItem('slotly_activeGroup');
  if (lastGroup && userGroups.find(g => g.id === lastGroup)) {
    activeGroupId = lastGroup;
  } else if (userGroups.length > 0) {
    activeGroupId = userGroups[0].id;
    localStorage.setItem('slotly_activeGroup', activeGroupId);
  }
  
  updateGroupsUI();
  if (activeGroupId) {
    loadGroupSlots(activeGroupId);
  } else {
    // No groups available, clear slots
    document.getElementById('slotsGrid').innerHTML = '';
    document.getElementById('emptyState').classList.remove('hidden');
  }
}

// ==================== AUTH FUNCTIONS ====================
document.getElementById('showSignup').addEventListener('click', (e) => {
  e.preventDefault();
  loginForm.classList.add('hidden');
  signupForm.classList.remove('hidden');
});

document.getElementById('showLogin').addEventListener('click', (e) => {
  e.preventDefault();
  signupForm.classList.add('hidden');
  loginForm.classList.remove('hidden');
});

document.getElementById('loginBtn').addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  
  if (!email || !password) {
    showToast('Please enter email and password', 'danger');
    return;
  }
  
  try {
    await auth.signInWithEmailAndPassword(email, password);
    showToast('Welcome back! 🎉', 'success');
  } catch (error) {
    console.error('Login error:', error);
    showToast(error.message, 'danger');
  }
});

document.getElementById('signupBtn').addEventListener('click', async () => {
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const username = document.getElementById('signupUsername').value.trim();
  
  if (!email || !password || !username) {
    showToast('Please fill all fields', 'danger');
    return;
  }
  
  if (password.length < 6) {
    showToast('Password must be at least 6 characters', 'danger');
    return;
  }
  
  try {
    const result = await auth.createUserWithEmailAndPassword(email, password);
    await db.ref(`users/${result.user.uid}`).set({
      uid: result.user.uid,
      email: email,
      username: username,
      displayName: username,
      createdAt: Date.now(),
      ownedGroups: {},
      joinedGroups: {}
    });
    showToast('Account created! 🎉', 'success');
  } catch (error) {
    console.error('Signup error:', error);
    showToast(error.message, 'danger');
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  // Clean up listeners before logout
  if (currentUser) {
    db.ref(`users/${currentUser.uid}/ownedGroups`).off();
    db.ref(`users/${currentUser.uid}/joinedGroups`).off();
    db.ref(`notifications/${currentUser.uid}`).off();
  }
  
  await auth.signOut();
  showToast('Logged out', 'success');
});

// ==================== UI SWITCHING ====================
function showAuthScreen() {
  authScreen.classList.remove('hidden');
  mainApp.classList.add('hidden');
  loginForm.classList.remove('hidden');
  signupForm.classList.add('hidden');
}

function showMainApp() {
  authScreen.classList.add('hidden');
  mainApp.classList.remove('hidden');
}

function updateProfileUI() {
  document.getElementById('userEmail').textContent = userProfile.email;
  document.getElementById('userDisplayName').textContent = userProfile.displayName || userProfile.username;
}

// ==================== GROUP MANAGEMENT ====================
async function generateInvitationCode(groupId) {
  if (!groupId) {
    showToast('No group selected', 'danger');
    return;
  }
  
  const code = Math.random().toString(36).substring(2, 10).toUpperCase();
  const inviteData = {
    code: code,
    groupId: groupId,
    createdBy: currentUser.uid,
    createdAt: Date.now(),
    usedBy: null
  };
  
  await db.ref(`invitations/${code}`).set(inviteData);
  await db.ref(`groups/${groupId}/invitations/${code}`).set(true);
  
  showToast(`Invitation code created: ${code}`, 'success');
  showInviteCodeModal(code);
}

function showInviteCodeModal(code) {
  document.getElementById('generatedCode').textContent = code;
  document.getElementById('inviteCodeModal').classList.remove('hidden');
}

document.getElementById('closeInviteModal').addEventListener('click', () => {
  document.getElementById('inviteCodeModal').classList.add('hidden');
});

document.getElementById('copyInviteCode').addEventListener('click', () => {
  const code = document.getElementById('generatedCode').textContent;
  navigator.clipboard.writeText(code);
  showToast('Code copied to clipboard! 📋', 'success');
});

// Join group with invitation code
document.getElementById('joinGroupBtn').addEventListener('click', async () => {
  const code = document.getElementById('joinCodeInput').value.trim().toUpperCase();
  
  if (!code) {
    showToast('Please enter an invitation code', 'danger');
    return;
  }
  
  try {
    const inviteSnapshot = await db.ref(`invitations/${code}`).once('value');
    
    if (!inviteSnapshot.exists()) {
      showToast('Invalid invitation code', 'danger');
      return;
    }
    
    const invite = inviteSnapshot.val();
    
    if (invite.usedBy && invite.usedBy[currentUser.uid]) {
      showToast('You have already used this code', 'danger');
      return;
    }
    
    const groupId = invite.groupId;
    
    // Check if user is already the owner of this group
    const groupSnapshot = await db.ref(`groups/${groupId}`).once('value');
    if (groupSnapshot.exists() && groupSnapshot.val().ownerId === currentUser.uid) {
      showToast('You are already the owner of this group!', 'danger');
      return;
    }
    
    // Add user to group
    await db.ref(`groups/${groupId}/members/${currentUser.uid}`).set({
      username: userProfile.username,
      joinedAt: Date.now(),
      inviteCode: code
    });
    
    // Add group to user
    await db.ref(`users/${currentUser.uid}/joinedGroups/${groupId}`).set(true);
    
    // Mark invite as used
    await db.ref(`invitations/${code}/usedBy/${currentUser.uid}`).set(Date.now());
    
    showToast('Joined group successfully! 🎉', 'success');
    document.getElementById('joinCodeInput').value = '';
    
  } catch (error) {
    console.error('Join group error:', error);
    showToast('Failed to join group', 'danger');
  }
});

// Create new group
document.getElementById('createGroupBtn').addEventListener('click', () => {
  document.getElementById('createGroupModal').classList.remove('hidden');
});

document.getElementById('cancelCreateGroup').addEventListener('click', () => {
  document.getElementById('createGroupModal').classList.add('hidden');
});

document.getElementById('confirmCreateGroup').addEventListener('click', async () => {
  const groupName = document.getElementById('newGroupName').value.trim();
  
  if (!groupName) {
    showToast('Please enter a group name', 'danger');
    return;
  }
  
  const groupId = db.ref().push().key;
  const groupData = {
    id: groupId,
    name: groupName,
    ownerId: currentUser.uid,
    ownerName: userProfile.username,
    createdAt: Date.now(),
    members: {
      [currentUser.uid]: {
        username: userProfile.username,
        joinedAt: Date.now(),
        role: 'owner'
      }
    },
    invitations: {},
    slots: {}
  };
  
  await db.ref(`groups/${groupId}`).set(groupData);
  await db.ref(`users/${currentUser.uid}/ownedGroups/${groupId}`).set(true);
  
  showToast('Group created! 🎉', 'success');
  document.getElementById('createGroupModal').classList.add('hidden');
  document.getElementById('newGroupName').value = '';
});

function updateGroupsUI() {
  const groupsList = document.getElementById('groupsList');
  groupsList.innerHTML = '';
  
  if (userGroups.length === 0) {
    groupsList.innerHTML = `
      <div class="text-center py-6 px-4 border border-dashed border-white/10 rounded-xl bg-white/5">
        <i class="fa-solid fa-users-slash text-2xl text-gray-500 mb-2"></i>
        <p class="text-gray-400 text-sm">No groups yet.</p>
        <p class="text-xs text-gray-500 mt-1">Create one or join with a code!</p>
      </div>
    `;
    return;
  }
  
  userGroups.forEach(group => {
    const isActive = group.id === activeGroupId;
    const groupCard = document.createElement('div');
    // Use glass-card style but lighter for list items
    groupCard.className = `p-4 rounded-xl cursor-pointer transition-all duration-200 border ${isActive ? 'bg-purple-600/20 border-purple-500/50 shadow-lg shadow-purple-500/10' : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'}`;
    
    const roleIcon = group.role === 'owner' ? '<i class="fa-solid fa-crown text-yellow-400 text-xs" title="Owner"></i>' : '<i class="fa-solid fa-user text-blue-400 text-xs" title="Member"></i>';
    const roleText = group.role === 'owner' ? 'Owner' : 'Member';
    
    groupCard.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <div onclick="switchGroup('${group.id}')" class="flex-1">
          <h3 class="font-bold text-white text-sm mb-1 truncate pr-2">${group.name}</h3>
          <p class="text-xs text-gray-400 flex items-center gap-1.5">
            ${roleIcon} <span>${roleText}</span>
          </p>
        </div>
        <div class="flex items-center gap-2">
          ${isActive ? '<div class="w-2 h-2 rounded-full bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.8)]"></div>' : ''}
          ${group.role === 'owner' ? `<button onclick="event.stopPropagation(); deleteGroup('${group.id}', '${group.name}')" class="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors" title="Delete group"><i class="fa-solid fa-trash-can text-xs"></i></button>` : `<button onclick="event.stopPropagation(); leaveGroup('${group.id}', '${group.name}')" class="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-orange-400 hover:bg-orange-500/10 transition-colors" title="Leave group"><i class="fa-solid fa-right-from-bracket text-xs"></i></button>`}
        </div>
      </div>
      ${group.role === 'owner' && isActive ? `
        <div class="border-t border-white/10 pt-3 mt-2">
          <button onclick="event.stopPropagation(); generateInvitationCode('${group.id}')" class="w-full py-2 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/20 text-pink-400 text-xs font-medium transition-all flex items-center justify-center gap-2">
            <i class="fa-solid fa-ticket"></i>
            <span>Generate Invite</span>
          </button>
        </div>
      ` : ''}
    `;
    
    groupsList.appendChild(groupCard);
  });
}

function switchGroup(groupId) {
  activeGroupId = groupId;
  localStorage.setItem('slotly_activeGroup', groupId);
  updateGroupsUI();
  loadGroupSlots(groupId);
}

async function deleteGroup(groupId, groupName) {
  if (!confirm(`Are you sure you want to delete "${groupName}"? This will remove all slots and cannot be undone.`)) {
    return;
  }
  
  try {
    // Remove group from database
    await db.ref(`groups/${groupId}`).remove();
    
    // Remove from user's owned groups
    await db.ref(`users/${currentUser.uid}/ownedGroups/${groupId}`).remove();
    
    showToast('Group deleted successfully', 'success');
    
    // Clear active group if deleted
    if (activeGroupId === groupId) {
      activeGroupId = null;
      localStorage.removeItem('slotly_activeGroup');
    }
  } catch (error) {
    console.error('Delete group error:', error);
    showToast('Failed to delete group', 'danger');
  }
}

async function leaveGroup(groupId, groupName) {
  if (!confirm(`Are you sure you want to leave "${groupName}"?`)) {
    return;
  }
  
  try {
    // Remove user from group members
    await db.ref(`groups/${groupId}/members/${currentUser.uid}`).remove();
    
    // Remove group from user's joined groups
    await db.ref(`users/${currentUser.uid}/joinedGroups/${groupId}`).remove();
    
    showToast('Left group successfully', 'success');
    
    // Clear active group if left
    if (activeGroupId === groupId) {
      activeGroupId = null;
      localStorage.removeItem('slotly_activeGroup');
    }
  } catch (error) {
    console.error('Leave group error:', error);
    showToast('Failed to leave group', 'danger');
  }
}

async function deleteGroup(groupId, groupName) {
  if (!confirm(`Are you sure you want to delete "${groupName}"? This will delete all slots and cannot be undone.`)) {
    return;
  }
  
  try {
    // Remove group from database
    await db.ref(`groups/${groupId}`).remove();
    
    // Remove from user's owned groups
    await db.ref(`users/${currentUser.uid}/ownedGroups/${groupId}`).remove();
    
    // If this was the active group, clear it
    if (activeGroupId === groupId) {
      activeGroupId = null;
      localStorage.removeItem('slotly_activeGroup');
    }
    
    // Reload profile to get updated ownedGroups
    await loadUserProfile(currentUser.uid);
    
    showToast('Group deleted! 🗑️', 'success');
  } catch (error) {
    console.error('Delete group error:', error);
    showToast('Failed to delete group', 'danger');
  }
}

// ==================== SLOTS MANAGEMENT ====================
function loadGroupSlots(groupId) {
  const slotsGrid = document.getElementById('slotsGrid');
  const emptyState = document.getElementById('emptyState');
  
  db.ref(`groups/${groupId}/slots`).off();
  db.ref(`groups/${groupId}/slots`).on('value', (snapshot) => {
    const slots = snapshot.val();
    slotsGrid.innerHTML = '';
    
    if (!slots || Object.keys(slots).length === 0) {
      emptyState.classList.remove('hidden');
      return;
    }
    
    emptyState.classList.add('hidden');
    
    Object.entries(slots).forEach(([slotId, slotData]) => {
      const slotCard = createSlotCard(slotId, slotData);
      slotsGrid.appendChild(slotCard);
    });
  });
}

function createSlotCard(slotId, slotData) {
  const card = document.createElement('div');
  // Glass card with hover effect
  card.className = 'glass-card rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-500/5 relative overflow-hidden group';
  
  const isFree = !slotData.takenBy;
  const isMine = slotData.takenBy === currentUser.uid;
  
  // Status configuration
  const statusConfig = isFree ? {
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    icon: 'fa-check-circle',
    text: 'Available'
  } : {
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    icon: 'fa-circle-xmark',
    text: 'Occupied'
  };
  
  let timeSinceTaken = '';
  if (!isFree && slotData.takenAt) {
    const minutes = Math.floor((Date.now() - slotData.takenAt) / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) timeSinceTaken = `${days}d ago`;
    else if (hours > 0) timeSinceTaken = `${hours}h ago`;
    else timeSinceTaken = `${minutes}m ago`;
  }
  
  card.innerHTML = `
    <!-- Decorative background gradient -->
    <div class="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${isFree ? 'from-emerald-500/10' : 'from-red-500/10'} to-transparent rounded-bl-full -mr-8 -mt-8 transition-all group-hover:scale-110"></div>

    <div class="relative z-10">
      <div class="flex items-start justify-between mb-6">
        <div>
          <h3 class="text-xl font-bold text-white mb-2 tracking-tight">${slotData.name}</h3>
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${statusConfig.bg} ${statusConfig.color} border ${statusConfig.border}">
              <i class="fa-solid ${statusConfig.icon}"></i> ${statusConfig.text}
            </span>
            ${!isFree ? `<span class="text-xs text-gray-500 flex items-center gap-1"><i class="fa-regular fa-clock"></i> ${timeSinceTaken}</span>` : ''}
          </div>
          ${!isFree ? `
            <div class="mt-3 flex items-center gap-2">
              <div class="w-6 h-6 rounded-full bg-gradient-to-br from-gray-700 to-gray-600 flex items-center justify-center text-xs text-white font-bold border border-white/10">
                ${slotData.takenByName ? slotData.takenByName.charAt(0).toUpperCase() : '?'}
              </div>
              <p class="text-sm text-gray-400">by <span class="text-gray-300 font-medium">${slotData.takenByName}</span></p>
            </div>
          ` : ''}
        </div>
        
        <button class="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-all opacity-0 group-hover:opacity-100" onclick="deleteSlot('${slotId}')" title="Delete slot">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
      
      <div class="mt-4">
        ${isFree ? `
          <button class="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-lg shadow-emerald-900/20 hover:shadow-emerald-500/20 hover:-translate-y-0.5 transition-all duration-200 flex items-center justify-center gap-2" onclick="takeSlot('${slotId}')">
            <span>Take Slot</span>
            <i class="fa-solid fa-hand-holding-hand"></i>
          </button>
        ` : isMine ? `
          <button class="w-full py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-500 hover:to-pink-500 text-white font-bold shadow-lg shadow-red-900/20 hover:shadow-red-500/20 hover:-translate-y-0.5 transition-all duration-200 flex items-center justify-center gap-2" onclick="releaseSlot('${slotId}')">
            <span>Release Slot</span>
            <i class="fa-solid fa-arrow-right-from-bracket"></i>
          </button>
        ` : `
          <button class="w-full py-2.5 rounded-xl bg-white/5 text-gray-500 cursor-not-allowed font-medium border border-white/5 flex items-center justify-center gap-2" disabled>
            <span>Occupied</span>
            <i class="fa-solid fa-lock"></i>
          </button>
        `}
      </div>
    </div>
  `;
  
  return card;
}

async function takeSlot(slotId) {
  if (!activeGroupId) return;
  
  try {
    const slotSnapshot = await db.ref(`groups/${activeGroupId}/slots/${slotId}`).once('value');
    const slotData = slotSnapshot.val();
    
    await db.ref(`groups/${activeGroupId}/slots/${slotId}`).update({
      takenBy: currentUser.uid,
      takenByName: userProfile.username,
      takenAt: Date.now()
    });
    
    showToast('Slot claimed! 🎯', 'success');
    
    // Notify other group members
    await notifyGroupMembers(activeGroupId, slotData.name, 'claimed');
  } catch (error) {
    console.error('Take slot error:', error);
    showToast('Failed to claim slot', 'danger');
  }
}

async function releaseSlot(slotId) {
  if (!activeGroupId) return;
  
  try {
    const slotSnapshot = await db.ref(`groups/${activeGroupId}/slots/${slotId}`).once('value');
    const slotData = slotSnapshot.val();
    
    await db.ref(`groups/${activeGroupId}/slots/${slotId}`).update({
      takenBy: null,
      takenByName: null,
      takenAt: null
    });
    
    showToast('Slot released! 👋', 'success');
    
    // Notify other group members
    await notifyGroupMembers(activeGroupId, slotData.name, 'released');
  } catch (error) {
    console.error('Release slot error:', error);
    showToast('Failed to release slot', 'danger');
  }
}

async function notifyGroupMembers(groupId, slotName, action) {
  try {
    // Get all group members
    const membersSnapshot = await db.ref(`groups/${groupId}/members`).once('value');
    const members = membersSnapshot.val();
    
    if (!members) return;
    
    // Send notification to all members except current user
    for (const memberId of Object.keys(members)) {
      if (memberId === currentUser.uid) continue;
      
      // Create notification in database
      await db.ref(`notifications/${memberId}`).push({
        title: `Slot ${action}`,
        body: `${userProfile.username} ${action} "${slotName}"`,
        groupId: groupId,
        timestamp: Date.now(),
        read: false
      });
    }
  } catch (error) {
    console.error('Notification error:', error);
  }
}

async function deleteSlot(slotId) {
  if (!activeGroupId) return;
  if (!confirm('Are you sure you want to delete this slot?')) return;
  
  try {
    await db.ref(`groups/${activeGroupId}/slots/${slotId}`).remove();
    showToast('Slot deleted! 🗑️', 'success');
  } catch (error) {
    console.error('Delete slot error:', error);
    showToast('Failed to delete slot', 'danger');
  }
}

// Add new slot
document.getElementById('addSlotBtn').addEventListener('click', () => {
  if (!activeGroupId) {
    showToast('Please select a group first', 'danger');
    return;
  }
  document.getElementById('addSlotModal').classList.remove('hidden');
  document.getElementById('slotNameInput').value = '';
  document.getElementById('slotNameInput').focus();
});

document.getElementById('cancelSlotBtn').addEventListener('click', () => {
  document.getElementById('addSlotModal').classList.add('hidden');
});

document.getElementById('createSlotBtn').addEventListener('click', async () => {
  if (!activeGroupId) return;
  
  const name = document.getElementById('slotNameInput').value.trim();
  
  if (!name) {
    showToast('Please enter a slot name', 'danger');
    return;
  }
  
  const slotId = db.ref().push().key;
  const slotData = {
    id: slotId,
    name: name,
    createdBy: currentUser.uid,
    createdByName: userProfile.username,
    createdAt: Date.now(),
    takenBy: null,
    takenByName: null,
    takenAt: null
  };
  
  try {
    await db.ref(`groups/${activeGroupId}/slots/${slotId}`).set(slotData);
    document.getElementById('addSlotModal').classList.add('hidden');
    showToast(`Slot "${name}" created! ✨`, 'success');
  } catch (error) {
    console.error('Create slot error:', error);
    showToast('Failed to create slot', 'danger');
  }
});

// Enter key handlers
document.getElementById('slotNameInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('createSlotBtn').click();
  }
});

document.getElementById('loginEmail').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('loginBtn').click();
  }
});

document.getElementById('loginPassword').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('loginBtn').click();
  }
});

document.getElementById('joinCodeInput').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('joinGroupBtn').click();
  }
});

// ==================== TOAST NOTIFICATIONS ====================
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' ? '<i class="fa-solid fa-circle-check text-xl"></i>' : '<i class="fa-solid fa-circle-exclamation text-xl"></i>';
  
  toast.innerHTML = `
    ${icon}
    <span>${message}</span>
  `;
  
  const container = document.getElementById('toastContainer');
  container.appendChild(toast);
  
  setTimeout(() => toast.classList.add('show'), 100);
  
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==================== THEME TOGGLE ====================
// Theme toggle removed as per request
// Defaulting to dark mode
document.body.classList.remove('light-mode');
localStorage.setItem('slotly_theme', 'dark');

// ==================== FOREGROUND NOTIFICATIONS ====================
if (messaging) {
  messaging.onMessage((payload) => {
    console.log('Foreground message received:', payload);
    
    const title = payload.notification?.title || 'Notification';
    const body = payload.notification?.body || 'You have a new notification';
    
    showToast(`${title}: ${body}`, 'success');
    
    // Also show browser notification if permission granted
    if (Notification.permission === 'granted') {
      new Notification(title, {
        body: body,
        icon: '/favicon.ico',
        badge: '/favicon.ico'
      });
    }
  });
}
