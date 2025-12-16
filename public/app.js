/**
 * AutoNote — AI-Powered Note Taking
 * Main Application Logic
 */

// ========================================
// State Management
// ========================================

const state = {
  // View state
  currentView: 'gallery', // 'gallery' or 'editor'
  
  // Drawing
  currentTool: 'pen',
  currentColor: '#1d1d1f',
  currentSize: 4,
  isDrawing: false,
  lastX: 0,
  lastY: 0,
  
  // Smooth drawing - store points for bezier curves
  points: [],
  lastTime: 0,
  lastVelocity: 0,
  lastLineWidth: 4,
  strokeStartTime: 0, // For taper-in effect
  
  // Scratch to erase detection
  scratchPoints: [],
  scratchDirectionChanges: 0,
  lastScratchDirection: null,
  scratchStartTime: 0,
  isScratchErasing: false,
  scratchBounds: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  
  // Canvas
  canvas: null,
  ctx: null,
  canvasWidth: 816, // Letter width at 96 DPI
  canvasHeight: 1056, // Letter height at 96 DPI
  pixelRatio: 1, // Device pixel ratio for HiDPI rendering
  
  // History for undo/redo
  history: [],
  historyIndex: -1,
  maxHistory: 50,
  
  // Gallery data
  notebooks: [],
  folders: [],
  labels: [],
  currentFilter: 'all',
  currentFolderId: null,
  currentLabelId: null,
  searchQuery: '',
  
  // Current notebook/page context
  currentNotebook: null,
  currentPage: 0,
  pages: [],
  
  // Tab system
  openTabs: [], // Array of { id, notebook, pages, currentPage, lastAccessed }
  activeTabId: null,
  
  // Text
  textItems: [],
  selectedTextItem: null,
  textPosition: { x: 0, y: 0 },
  
  // Graph objects (draggable/resizable)
  graphObjects: [],
  selectedGraph: null,
  isResizingGraph: false,
  isDraggingGraph: false,
  graphDragOffset: { x: 0, y: 0 },
  resizeHandle: null,
  graphCanvas: null,
  graphCtx: null,
  
  // Image objects (draggable/resizable)
  imageObjects: [],
  selectedImage: null,
  isResizingImage: false,
  isDraggingImage: false,
  imageDragOffset: { x: 0, y: 0 },
  imageResizeHandle: null,
  
  // AI
  aiPanelOpen: true,
  aiContext: null,
  aiMessages: [],
  
  // AI Selection
  isAiSelecting: false,
  aiSelectionStart: null,
  aiSelectionEnd: null,
  aiSelectionImage: null,
  
  // Lasso Selection
  isLassoing: false,
  lassoPoints: [],
  lassoSelection: null,  // {path, bounds, imageData, originalBounds, originalPath, originalImageData}
  isMovingSelection: false,
  isResizingSelection: false,
  resizeHandle: null,  // 'nw', 'ne', 'sw', 'se'
  resizeStartPos: null,
  selectionOffset: { x: 0, y: 0 },
  clipboardSelection: null,
  selectionPinchStart: null,  // For pinch-to-resize
  
  // Settings
  theme: 'light',
  paperStyle: 'lined',
  
  // Zoom
  zoom: 1,
  minZoom: 0.25,
  maxZoom: 4,
  zoomStep: 0.1,
  
  // Pinch zoom state
  isPinching: false,
  pinchStartDistance: 0,
  pinchStartZoom: 1,
  lastPinchCenter: { x: 0, y: 0 },
  
  // Input type tracking (to prevent duplicate mouse+touch events)
  lastInputType: null, // 'mouse' or 'touch'
  lastInputTime: 0,
  lastDrawStartTime: 0,
  lastDrawStartPos: null
};

// ========================================
// Initialization
// ========================================

document.addEventListener('DOMContentLoaded', () => {
  // Load data first
  loadGalleryData();
  
  // Initialize gallery
  initGallery();
  
  // Initialize editor (but keep hidden)
  try { initCanvas(); } catch(e) { console.error('initCanvas error:', e); }
  try { initToolbar(); } catch(e) { console.error('initToolbar error:', e); }
  try { initColorPicker(); } catch(e) { console.error('initColorPicker error:', e); }
  try { initAIPanel(); } catch(e) { console.error('initAIPanel error:', e); }
  try { initAISelection(); } catch(e) { console.error('initAISelection error:', e); }
  try { initLassoActions(); } catch(e) { console.error('initLassoActions error:', e); }
  try { initAIChatPopup(); } catch(e) { console.error('initAIChatPopup error:', e); }
  try { initKeyboardShortcuts(); } catch(e) { console.error('initKeyboardShortcuts error:', e); }
  try { initPageManagement(); } catch(e) { console.error('initPageManagement error:', e); }
  try { initSettings(); } catch(e) { console.error('initSettings error:', e); }
  try { initTabBar(); } catch(e) { console.error('initTabBar error:', e); }
  try { initSidebar(); } catch(e) { console.error('initSidebar error:', e); }
  
  // Show gallery view
  showGalleryView();
  
  // Save on page unload
  window.addEventListener('beforeunload', () => {
    // Save current tab state
    saveCurrentTabState();
    
    // Save all open tabs back to notebooks
    state.openTabs.forEach(tab => {
      const notebook = state.notebooks.find(n => n.id === tab.id);
      if (notebook) {
        notebook.pages = tab.pages;
        notebook.updatedAt = Date.now();
      }
    });
    
    saveGalleryData();
  });
});

// ========================================
// Gallery Functions
// ========================================

function loadGalleryData() {
  try {
    const saved = localStorage.getItem('autonote_gallery');
    if (saved) {
      const data = JSON.parse(saved);
      state.notebooks = data.notebooks || [];
      state.folders = data.folders || [];
      state.labels = data.labels || [];
    }
    
    // Create default notebook if none exist
    if (state.notebooks.length === 0) {
      state.notebooks.push({
        id: generateId(),
        name: 'My Notes',
        color: '#007AFF',
        folderId: null,
        labelIds: [],
        favorite: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        pages: [{ id: generateId(), name: 'Untitled Page', data: null, textItems: [] }]
      });
    }
  } catch (e) {
    console.warn('Could not load gallery data:', e);
    // Create default notebook
    state.notebooks = [{
      id: generateId(),
      name: 'My Notes',
      color: '#007AFF',
      folderId: null,
      labelIds: [],
      favorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: [{ id: generateId(), name: 'Untitled Page', data: null, textItems: [] }]
    }];
  }
}

function saveGalleryData() {
  try {
    localStorage.setItem('autonote_gallery', JSON.stringify({
      notebooks: state.notebooks,
      folders: state.folders,
      labels: state.labels
    }));
  } catch (e) {
    console.warn('Could not save gallery data:', e);
  }
}

function generateId() {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

function initGallery() {
  // Search
  const searchInput = document.getElementById('searchInput');
  searchInput.addEventListener('input', debounce((e) => {
    state.searchQuery = e.target.value.toLowerCase();
    renderNotebookGrid();
  }, 200));
  
  // Keyboard shortcut for search
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      searchInput.focus();
    }
  });
  
  // Navigation items
  document.querySelectorAll('.gallery-nav-item').forEach(item => {
    item.addEventListener('click', () => {
      setGalleryFilter(item.dataset.filter);
    });
  });
  
  // View toggle
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const grid = document.getElementById('notebookGrid');
      grid.className = btn.dataset.view === 'list' ? 'notebook-grid list-view' : 'notebook-grid';
    });
  });
  
  // New dropdown
  const newDropdown = document.getElementById('newDropdown');
  const newBtn = document.getElementById('newBtn');
  const newMenu = document.getElementById('newMenu');
  
  newBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    newDropdown.classList.toggle('open');
  });
  
  // Close dropdown when clicking outside
  document.addEventListener('click', () => {
    newDropdown.classList.remove('open');
  });
  
  // New Note (shows modal)
  document.getElementById('newNoteBtn').addEventListener('click', () => {
    newDropdown.classList.remove('open');
    showCreateNoteModal();
  });
  
  // New Notebook
  document.getElementById('newNotebookBtn').addEventListener('click', () => {
    newDropdown.classList.remove('open');
    showCreateNotebookModal();
  });
  
  // Import
  document.getElementById('importBtn').addEventListener('click', () => {
    newDropdown.classList.remove('open');
    showImportDialog();
  });
  
  // Empty state buttons
  document.getElementById('createFirstNotebook').addEventListener('click', showCreateNotebookModal);
  document.getElementById('createFirstNote').addEventListener('click', showCreateNoteModal);
  
  // Create folder
  document.getElementById('addFolder').addEventListener('click', showCreateFolderModal);
  
  // Create label
  document.getElementById('addLabel').addEventListener('click', showCreateLabelModal);
  
  // Gallery settings
  document.getElementById('gallerySettings').addEventListener('click', () => {
    document.getElementById('settingsModal').classList.add('visible');
  });
  
  // Back to gallery button (legacy - now using tab bar)
  const backToGalleryBtn = document.getElementById('backToGallery');
  if (backToGalleryBtn) {
    backToGalleryBtn.addEventListener('click', async () => {
      await saveCurrentNotebook();
      showGalleryView();
    });
  }
  
  // Initialize modals
  initCreateNotebookModal();
  initCreateNoteModal();
  initCreateFolderModal();
  initCreateLabelModal();
  
  // Render initial content
  renderGallery();
}

function renderGallery() {
  renderFolderList();
  renderLabelList();
  renderNotebookGrid();
  updateCounts();
}

function renderFolderList() {
  const list = document.getElementById('folderList');
  list.innerHTML = '';
  
  state.folders.forEach(folder => {
    const item = document.createElement('div');
    item.className = 'folder-item' + (state.currentFolderId === folder.id ? ' active' : '');
    item.innerHTML = `
      <span class="folder-icon">${folder.icon}</span>
      <span>${folder.name}</span>
    `;
    item.addEventListener('click', () => {
      state.currentFilter = 'folder';
      state.currentFolderId = folder.id;
      state.currentLabelId = null;
      updateGalleryNav();
      renderNotebookGrid();
      document.getElementById('galleryTitle').textContent = folder.name;
    });
    list.appendChild(item);
  });
}

function renderLabelList() {
  const list = document.getElementById('labelList');
  list.innerHTML = '';
  
  state.labels.forEach(label => {
    const item = document.createElement('div');
    item.className = 'label-item' + (state.currentLabelId === label.id ? ' active' : '');
    item.innerHTML = `
      <span class="label-dot" style="background:${label.color}"></span>
      <span>${label.name}</span>
    `;
    item.addEventListener('click', () => {
      state.currentFilter = 'label';
      state.currentLabelId = label.id;
      state.currentFolderId = null;
      updateGalleryNav();
      renderNotebookGrid();
      document.getElementById('galleryTitle').textContent = label.name;
    });
    list.appendChild(item);
  });
}

function renderNotebookGrid() {
  const grid = document.getElementById('notebookGrid');
  const emptyState = document.getElementById('galleryEmpty');
  const searchEmpty = document.getElementById('searchEmpty');
  
  // Filter notebooks
  let filtered = state.notebooks.filter(notebook => {
    // Search filter
    if (state.searchQuery) {
      const matchesName = notebook.name.toLowerCase().includes(state.searchQuery);
      const matchesLabel = notebook.labelIds.some(id => {
        const label = state.labels.find(l => l.id === id);
        return label && label.name.toLowerCase().includes(state.searchQuery);
      });
      if (!matchesName && !matchesLabel) return false;
    }
    
    // Category filter
    switch (state.currentFilter) {
      case 'favorites':
        return notebook.favorite;
      case 'recent':
        return true; // Will sort by date
      case 'folder':
        return notebook.folderId === state.currentFolderId;
      case 'label':
        return notebook.labelIds.includes(state.currentLabelId);
      default:
        return true;
    }
  });
  
  // Sort
  if (state.currentFilter === 'recent') {
    filtered.sort((a, b) => b.updatedAt - a.updatedAt);
    filtered = filtered.slice(0, 10);
  } else {
    filtered.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  
  // Show/hide empty states
  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (state.searchQuery) {
      emptyState.classList.add('hidden');
      searchEmpty.classList.remove('hidden');
    } else {
      emptyState.classList.remove('hidden');
      searchEmpty.classList.add('hidden');
    }
  } else {
    emptyState.classList.add('hidden');
    searchEmpty.classList.add('hidden');
    
    grid.innerHTML = filtered.map(notebook => {
      const coverStyle = getNotebookCoverStyle(notebook);
      const coverEmoji = notebook.cover?.emoji || '📄';
      // Use thumbnail if available, otherwise try to use first page data
      const thumbnailSrc = notebook.thumbnail || notebook.pages?.[0]?.data;
      const hasThumbnail = thumbnailSrc && thumbnailSrc.length > 100;
      
      // Get paper color for cover background
      const paperColor = notebook.paperSettings?.paperColor || 'light';
      const paperBgColors = {
        'light': '#ffffff',
        'cream': '#FDF8E8',
        'dark': '#2C2C2E',
        'black': '#1C1C1E'
      };
      const coverBg = paperBgColors[paperColor] || '#ffffff';
      
      return `
        <div class="notebook-card" data-id="${notebook.id}">
          <div class="notebook-cover ${hasThumbnail ? 'has-preview' : ''}" style="${hasThumbnail ? `background-color: ${coverBg}` : coverStyle}" data-paper-color="${paperColor}">
            ${hasThumbnail ? `<img class="cover-preview" src="${thumbnailSrc}" alt="Preview" style="background-color: ${coverBg}">` : ''}
            <span class="cover-emoji ${hasThumbnail ? 'hidden' : ''}">${coverEmoji}</span>
          </div>
          <div class="notebook-info">
            <div class="notebook-title">${notebook.name}</div>
            <div class="notebook-meta">
              <span>${notebook.pages.length} page${notebook.pages.length !== 1 ? 's' : ''}</span>
              <span>·</span>
              <span>${formatDate(notebook.updatedAt)}</span>
            </div>
            ${notebook.labelIds.length > 0 ? `
              <div class="notebook-labels">
                ${notebook.labelIds.map(id => {
                  const label = state.labels.find(l => l.id === id);
                  return label ? `<span class="notebook-label" style="background:${label.color}">${label.name}</span>` : '';
                }).join('')}
              </div>
            ` : ''}
          </div>
          <div class="notebook-actions">
            <button class="notebook-favorite ${notebook.favorite ? 'active' : ''}" data-id="${notebook.id}" title="Favorite">
              ${notebook.favorite ? '⭐' : '☆'}
            </button>
            <button class="notebook-delete" data-id="${notebook.id}" title="Delete">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');
    
    // Add click handlers
    grid.querySelectorAll('.notebook-card').forEach(card => {
      card.addEventListener('click', (e) => {
        // Don't open notebook if clicking action buttons
        if (e.target.closest('.notebook-actions')) return;
        openNotebook(card.dataset.id);
      });
    });
    
    // Favorite buttons
    grid.querySelectorAll('.notebook-favorite').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(btn.dataset.id);
      });
    });
    
    // Delete buttons
    grid.querySelectorAll('.notebook-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showDeleteConfirmation(btn.dataset.id);
      });
    });
  }
}

function setGalleryFilter(filter) {
  state.currentFilter = filter;
  state.currentFolderId = null;
  state.currentLabelId = null;
  updateGalleryNav();
  renderNotebookGrid();
  
  const titles = {
    'all': 'All Notes',
    'recent': 'Recent',
    'favorites': 'Favorites'
  };
  document.getElementById('galleryTitle').textContent = titles[filter] || 'All Notes';
}

function updateGalleryNav() {
  document.querySelectorAll('.gallery-nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.filter === state.currentFilter);
  });
  document.querySelectorAll('.folder-item').forEach(item => {
    item.classList.remove('active');
  });
  document.querySelectorAll('.label-item').forEach(item => {
    item.classList.remove('active');
  });
}

function updateCounts() {
  document.getElementById('allNotesCount').textContent = state.notebooks.length;
  document.getElementById('favoritesCount').textContent = state.notebooks.filter(n => n.favorite).length;
}

function toggleFavorite(notebookId) {
  const notebook = state.notebooks.find(n => n.id === notebookId);
  if (notebook) {
    notebook.favorite = !notebook.favorite;
    saveGalleryData();
    renderNotebookGrid();
    updateCounts();
  }
}

function showDeleteConfirmation(notebookId) {
  const notebook = state.notebooks.find(n => n.id === notebookId);
  if (!notebook) return;
  
  // Create or get the delete modal
  let modal = document.getElementById('deleteConfirmModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'deleteConfirmModal';
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content delete-confirm-modal">
        <div class="delete-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
            <line x1="10" y1="11" x2="10" y2="17"/>
            <line x1="14" y1="11" x2="14" y2="17"/>
          </svg>
        </div>
        <h3 class="delete-title">Delete Notebook?</h3>
        <p class="delete-message">This will permanently delete "<span id="deleteNotebookName"></span>" and all its pages. This action cannot be undone.</p>
        <div class="delete-actions">
          <button class="btn-cancel" id="cancelDelete">Cancel</button>
          <button class="btn-delete" id="confirmDelete">Delete</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    
    // Event listeners
    document.getElementById('cancelDelete').addEventListener('click', hideDeleteConfirmation);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) hideDeleteConfirmation();
    });
  }
  
  // Set the notebook name and ID
  document.getElementById('deleteNotebookName').textContent = notebook.name;
  document.getElementById('confirmDelete').onclick = () => deleteNotebook(notebookId);
  
  // Show modal
  modal.classList.add('visible');
}

function hideDeleteConfirmation() {
  const modal = document.getElementById('deleteConfirmModal');
  if (modal) {
    modal.classList.remove('visible');
  }
}

function deleteNotebook(notebookId) {
  const index = state.notebooks.findIndex(n => n.id === notebookId);
  if (index !== -1) {
    state.notebooks.splice(index, 1);
    saveGalleryData();
    renderGallery();
    hideDeleteConfirmation();
    
    // Show toast notification
    showToast('Notebook deleted');
  }
}

function showToast(message, duration = 3000) {
  // Remove existing toast
  const existingToast = document.querySelector('.toast-notification');
  if (existingToast) existingToast.remove();
  
  const toast = document.createElement('div');
  toast.className = 'toast-notification';
  toast.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
    <span>${message}</span>
  `;
  document.body.appendChild(toast);
  
  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });
  
  // Auto remove
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

function formatDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;
  
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago';
  
  return date.toLocaleDateString();
}

function getNotebookCoverStyle(notebook) {
  // Handle legacy notebooks with just color
  if (notebook.color && !notebook.cover) {
    return `background: ${notebook.color}20`;
  }
  
  const cover = notebook.cover;
  if (!cover) return 'background: #007AFF20';
  
  switch (cover.type) {
    case 'color':
      return `background: ${cover.value}`;
    case 'gradient':
      return `background: ${cover.value}`;
    case 'pattern':
      return `background: ${getPatternCSS(cover.value, cover.patternColor)}; background-size: 16px 16px`;
    case 'image':
      return `background: url(${cover.image}) center/cover`;
    default:
      return `background: ${cover.value || '#007AFF'}`;
  }
}

async function openNotebook(notebookId) {
  const notebook = state.notebooks.find(n => n.id === notebookId);
  if (!notebook) return;
  
  // Check if notebook is already open in a tab
  const existingTab = state.openTabs.find(t => t.id === notebookId);
  if (existingTab) {
    // Switch to existing tab
    await switchToTab(notebookId);
    showEditorView();
    return;
  }
  
  // Save current tab state before opening new one
  await saveCurrentTabState();
  
  // Create new tab
  const newTab = {
    id: notebookId,
    notebook: notebook,
    pages: JSON.parse(JSON.stringify(notebook.pages)), // Deep copy
    currentPage: 0,
    lastAccessed: Date.now()
  };
  
  state.openTabs.push(newTab);
  state.activeTabId = notebookId;
  
  // Set current notebook
  state.currentNotebook = notebook;
  state.pages = newTab.pages;
  state.currentPage = 0;
  
  // Apply paper settings if they exist
  let paperColor = 'light';
  if (notebook.paperSettings) {
    state.canvasWidth = notebook.paperSettings.width;
    state.canvasHeight = notebook.paperSettings.height;
    
    // Apply paper color
    paperColor = notebook.paperSettings.paperColor || 'light';
    document.documentElement.setAttribute('data-paper-color', paperColor);
    
    // Apply paper style
    const paperStyle = notebook.paperSettings.paperStyle || 'lined';
    document.documentElement.setAttribute('data-paper', paperStyle);
  } else {
    // Default settings for legacy notebooks
    state.canvasWidth = 816;
    state.canvasHeight = 1056;
    document.documentElement.setAttribute('data-paper-color', 'light');
    document.documentElement.setAttribute('data-paper', 'lined');
  }
  
  // Auto-switch pen color based on paper color
  const isDarkPaper = paperColor === 'dark' || paperColor === 'black';
  const appropriateColor = isDarkPaper ? '#ffffff' : '#1d1d1f';
  setColor(appropriateColor);
  
  // Resize canvas to new dimensions
  resizeCanvas();
  
  // Update notebook's last accessed time
  notebook.updatedAt = Date.now();
  saveGalleryData();
  
  // Load first page
  loadCurrentPage();
  
  // Update UI
  updatePageList();
  updatePageNav();
  renderTabs();
  
  // Show editor
  showEditorView();
}

function loadCurrentPage() {
  const page = state.pages[state.currentPage];
  
  // Clear selected graph and image
  state.selectedGraph = null;
  state.selectedImage = null;
  
  // Load graph objects for this page
  state.graphObjects = page?.graphObjects ? JSON.parse(JSON.stringify(page.graphObjects)) : [];
  
  // Load image objects for this page
  state.imageObjects = page?.imageObjects ? JSON.parse(JSON.stringify(page.imageObjects)) : [];
  
  if (page && page.data) {
    const img = new Image();
    img.onload = () => {
      // Clear canvas properly
      state.ctx.save();
      state.ctx.setTransform(1, 0, 0, 1, 0, 0);
      state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
      state.ctx.restore();
      applyCanvasScale();
      
      // Draw at logical size (context is already scaled)
      state.ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
      
      // Draw graph and image objects on top
      drawAllGraphObjects();
      drawAllImageObjects();
    };
    img.src = page.data;
  } else {
    clearCanvas(false);
    // Draw any graph and image objects
    drawAllGraphObjects();
    drawAllImageObjects();
  }
  
  state.textItems = page?.textItems ? JSON.parse(JSON.stringify(page.textItems)) : [];
  renderTextItems();
}

async function saveCurrentNotebook() {
  if (!state.currentNotebook) return;
  
  // Save merged page data (main canvas + overlay with graphs/images)
  const currentPageData = await getMergedCanvasData();
  state.pages[state.currentPage].data = currentPageData;
  state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
  state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
  state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  
  console.log('Saved page data, length:', currentPageData?.length);
  
  // Generate thumbnail from the first page's saved data
  const firstPageData = state.currentPage === 0 ? currentPageData : state.pages[0]?.data;
  const paperColor = state.currentNotebook?.paperSettings?.paperColor || 'light';
  
  if (firstPageData) {
    generateThumbnailFromPageData(firstPageData, paperColor).then(thumb => {
      if (thumb) {
        state.currentNotebook.thumbnail = thumb;
      }
      // Update notebook
      state.currentNotebook.pages = state.pages;
      state.currentNotebook.updatedAt = Date.now();
      saveGalleryData();
    });
  } else {
    // Update notebook without thumbnail
    state.currentNotebook.pages = state.pages;
    state.currentNotebook.updatedAt = Date.now();
    saveGalleryData();
  }
}

function generateThumbnailFromPageData(pageData, paperColor = 'light') {
  return new Promise((resolve) => {
    if (!pageData || pageData.length < 100) {
      console.log('Invalid page data for thumbnail');
      resolve(null);
      return;
    }
    
    const img = new Image();
    img.onload = () => {
      const thumbnailCanvas = document.createElement('canvas');
      const thumbWidth = 400; // Higher res for better quality
      const thumbHeight = 520;
      thumbnailCanvas.width = thumbWidth;
      thumbnailCanvas.height = thumbHeight;
      const ctx = thumbnailCanvas.getContext('2d');
      
      // Get background color based on paper color
      const paperBgColors = {
        'light': '#ffffff',
        'cream': '#FDF8E8',
        'dark': '#2C2C2E',
        'black': '#1C1C1E'
      };
      const bgColor = paperBgColors[paperColor] || '#ffffff';
      
      // Draw paper background first (for transparency)
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, thumbWidth, thumbHeight);
      
      // Draw the page content scaled to fit
      const aspectRatio = img.width / img.height;
      const thumbAspect = thumbWidth / thumbHeight;
      
      let drawWidth, drawHeight, drawX, drawY;
      
      if (aspectRatio > thumbAspect) {
        // Image is wider - fit to width
        drawWidth = thumbWidth;
        drawHeight = thumbWidth / aspectRatio;
        drawX = 0;
        drawY = 0; // Align to top
      } else {
        // Image is taller - fit to height
        drawHeight = thumbHeight;
        drawWidth = thumbHeight * aspectRatio;
        drawX = (thumbWidth - drawWidth) / 2;
        drawY = 0;
      }
      
      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
      
      resolve(thumbnailCanvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => {
      console.error('Failed to load page data for thumbnail');
      resolve(null);
    };
    img.src = pageData;
  });
}


// ========================================
// Tab Management
// ========================================

async function saveCurrentTabState() {
  if (!state.activeTabId) return;
  
  const tab = state.openTabs.find(t => t.id === state.activeTabId);
  if (!tab) return;
  
  // Save current canvas to page data (merge main canvas + overlay)
  if (state.canvas) {
    const pageData = await getMergedCanvasData();
    state.pages[state.currentPage].data = pageData;
    state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
    state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
    state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  }
  
  // Update tab state
  tab.pages = JSON.parse(JSON.stringify(state.pages));
  tab.currentPage = state.currentPage;
  tab.lastAccessed = Date.now();
}

// Save and sync current tab to notebook (for when going to home page)
async function saveAndSyncToNotebook() {
  if (!state.activeTabId) return;
  
  // First save current tab state
  await saveCurrentTabState();
  
  // Then sync to the notebook
  const tab = state.openTabs.find(t => t.id === state.activeTabId);
  if (!tab) return;
  
  const notebook = state.notebooks.find(n => n.id === tab.id);
  if (!notebook) return;
  
  // Update notebook with tab's pages
  notebook.pages = JSON.parse(JSON.stringify(tab.pages));
  notebook.updatedAt = Date.now();
  
  // Generate thumbnail from first page
  const firstPageData = tab.pages[0]?.data;
  const paperColor = notebook.paperSettings?.paperColor || 'light';
  
  if (firstPageData && firstPageData.length > 100) {
    const thumb = await generateThumbnailFromPageData(firstPageData, paperColor);
    if (thumb) {
      notebook.thumbnail = thumb;
    }
  }
  
  saveGalleryData();
}

// Helper function to merge main canvas and overlay canvas
async function getMergedCanvasData() {
  if (!state.canvas) return null;
  
  const mergedCanvas = document.createElement('canvas');
  mergedCanvas.width = state.canvas.width;
  mergedCanvas.height = state.canvas.height;
  const mergedCtx = mergedCanvas.getContext('2d');
  
  // Draw the main canvas (pen strokes, paper background, etc.)
  mergedCtx.drawImage(state.canvas, 0, 0);
  
  // Draw all image objects (wait for each to load)
  if (state.imageObjects && state.imageObjects.length > 0) {
    for (const imgObj of state.imageObjects) {
      await drawImageObjectToContext(mergedCtx, imgObj);
    }
  }
  
  // Draw all graph objects on top (wait for each to load)
  if (state.graphObjects && state.graphObjects.length > 0) {
    for (const graph of state.graphObjects) {
      await drawGraphObjectToContext(mergedCtx, graph);
    }
  }
  
  return mergedCanvas.toDataURL('image/png');
}

// Draw a graph object to a specific context (for saving/exporting)
function drawGraphObjectToContext(ctx, graph) {
  return new Promise((resolve) => {
    if (!graph || !graph.imageData) {
      resolve();
      return;
    }
    
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, graph.x, graph.y, graph.width, graph.height);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = graph.imageData;
  });
}

// Draw an image object to a specific context (for saving/exporting)
function drawImageObjectToContext(ctx, imgObj) {
  return new Promise((resolve) => {
    if (!imgObj || !imgObj.src) {
      resolve();
      return;
    }
    
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, imgObj.x, imgObj.y, imgObj.width, imgObj.height);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = imgObj.src;
  });
}

async function switchToTab(tabId) {
  if (tabId === state.activeTabId) return;
  
  // Save current tab state
  await saveCurrentTabState();
  
  const tab = state.openTabs.find(t => t.id === tabId);
  if (!tab) return;
  
  // Update active tab
  state.activeTabId = tabId;
  tab.lastAccessed = Date.now();
  
  // Load notebook data from tab
  state.currentNotebook = tab.notebook;
  state.pages = tab.pages;
  state.currentPage = tab.currentPage;
  
  // Apply paper settings
  let paperColor = 'light';
  if (tab.notebook.paperSettings) {
    state.canvasWidth = tab.notebook.paperSettings.width;
    state.canvasHeight = tab.notebook.paperSettings.height;
    paperColor = tab.notebook.paperSettings.paperColor || 'light';
    document.documentElement.setAttribute('data-paper-color', paperColor);
    const paperStyle = tab.notebook.paperSettings.paperStyle || 'lined';
    document.documentElement.setAttribute('data-paper', paperStyle);
  } else {
    state.canvasWidth = 816;
    state.canvasHeight = 1056;
    document.documentElement.setAttribute('data-paper-color', 'light');
    document.documentElement.setAttribute('data-paper', 'lined');
  }
  
  // Auto-switch pen color based on paper color
  const isDarkPaper = paperColor === 'dark' || paperColor === 'black';
  const appropriateColor = isDarkPaper ? '#ffffff' : '#1d1d1f';
  setColor(appropriateColor);
  
  // Resize canvas
  resizeCanvas();
  
  // Load page
  loadCurrentPage();
  
  // Update UI
  updatePageList();
  updatePageNav();
  renderTabs();
}

async function closeTab(tabId, event) {
  if (event) {
    event.stopPropagation();
  }
  
  const tabIndex = state.openTabs.findIndex(t => t.id === tabId);
  if (tabIndex === -1) return;
  
  // Save the tab's data back to notebook before closing
  const tab = state.openTabs[tabIndex];
  if (tab) {
    // If this is the active tab, save current canvas state
    if (tabId === state.activeTabId && state.canvas) {
      const pageData = await getMergedCanvasData();
      state.pages[state.currentPage].data = pageData;
      state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
      state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
      state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
      tab.pages = state.pages;
    }
    
    // Update notebook with tab's pages
    const notebook = state.notebooks.find(n => n.id === tabId);
    if (notebook) {
      notebook.pages = tab.pages;
      notebook.updatedAt = Date.now();
      
      // Always generate thumbnail from first page
      const firstPageData = tab.pages[0]?.data;
      const paperColor = notebook.paperSettings?.paperColor || 'light';
      if (firstPageData && firstPageData.length > 100) {
        const thumb = await generateThumbnailFromPageData(firstPageData, paperColor);
        if (thumb) {
          notebook.thumbnail = thumb;
        }
      }
      saveGalleryData();
    }
  }
  
  // Remove tab
  state.openTabs.splice(tabIndex, 1);
  
  // If we closed the active tab, switch to another or go to gallery
  if (tabId === state.activeTabId) {
    if (state.openTabs.length > 0) {
      // Switch to the most recently accessed tab
      const nextTab = state.openTabs.reduce((a, b) => 
        a.lastAccessed > b.lastAccessed ? a : b
      );
      await switchToTab(nextTab.id);
    } else {
      // No more tabs, go back to gallery
      state.activeTabId = null;
      state.currentNotebook = null;
      showGalleryView();
    }
  }
  
  renderTabs();
}

function closeAllTabs() {
  // Save all tabs
  state.openTabs.forEach(tab => {
    const notebook = state.notebooks.find(n => n.id === tab.id);
    if (notebook) {
      notebook.pages = tab.pages;
      notebook.updatedAt = Date.now();
    }
  });
  
  saveGalleryData();
  
  state.openTabs = [];
  state.activeTabId = null;
  state.currentNotebook = null;
  
  showGalleryView();
}

function renderTabs() {
  const tabList = document.getElementById('tabList');
  if (!tabList) return;
  
  tabList.innerHTML = state.openTabs.map((tab, index) => {
    const emoji = tab.notebook.cover?.emoji || '📓';
    const name = tab.notebook.name || 'Untitled';
    const isActive = tab.id === state.activeTabId;
    
    return `
      <div class="tab-item ${isActive ? 'active' : ''}" data-tab-id="${tab.id}" data-tab-index="${index}" draggable="true">
        <span class="tab-emoji">${emoji}</span>
        <span class="tab-name">${name}</span>
        <button class="tab-close" data-tab-id="${tab.id}">×</button>
      </div>
    `;
  }).join('');
  
  // Add click handlers
  tabList.querySelectorAll('.tab-item').forEach(tabEl => {
    const tabId = tabEl.dataset.tabId;
    
    tabEl.addEventListener('click', (e) => {
      if (!e.target.classList.contains('tab-close')) {
        switchToTab(tabId);
      }
    });
    
    // Middle-click to close tab
    tabEl.addEventListener('mousedown', (e) => {
      if (e.button === 1) { // Middle mouse button
        e.preventDefault();
        closeTab(tabId, e);
      }
    });
    
    // Drag and drop handlers
    tabEl.addEventListener('dragstart', handleTabDragStart);
    tabEl.addEventListener('dragend', handleTabDragEnd);
    tabEl.addEventListener('dragover', handleTabDragOver);
    tabEl.addEventListener('dragenter', handleTabDragEnter);
    tabEl.addEventListener('dragleave', handleTabDragLeave);
    tabEl.addEventListener('drop', handleTabDrop);
  });
  
  tabList.querySelectorAll('.tab-close').forEach(btn => {
    btn.addEventListener('click', (e) => {
      closeTab(btn.dataset.tabId, e);
    });
  });
}

// Tab drag and drop state
let draggedTab = null;
let draggedTabIndex = null;

function handleTabDragStart(e) {
  draggedTab = this;
  draggedTabIndex = parseInt(this.dataset.tabIndex);
  
  // Set drag data
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', this.dataset.tabId);
  
  // Add dragging class after a small delay for better visual feedback
  setTimeout(() => {
    this.classList.add('dragging');
  }, 0);
}

function handleTabDragEnd(e) {
  this.classList.remove('dragging');
  
  // Remove all drag-over classes
  document.querySelectorAll('.tab-item').forEach(tab => {
    tab.classList.remove('drag-over-left', 'drag-over-right');
  });
  
  draggedTab = null;
  draggedTabIndex = null;
}

function handleTabDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  
  if (this === draggedTab) return;
  
  // Determine if we're on the left or right half of the tab
  const rect = this.getBoundingClientRect();
  const midpoint = rect.left + rect.width / 2;
  
  if (e.clientX < midpoint) {
    this.classList.add('drag-over-left');
    this.classList.remove('drag-over-right');
  } else {
    this.classList.add('drag-over-right');
    this.classList.remove('drag-over-left');
  }
}

function handleTabDragEnter(e) {
  e.preventDefault();
  if (this !== draggedTab) {
    this.classList.add('drag-over');
  }
}

function handleTabDragLeave(e) {
  this.classList.remove('drag-over', 'drag-over-left', 'drag-over-right');
}

function handleTabDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  
  if (this === draggedTab) return;
  
  const targetIndex = parseInt(this.dataset.tabIndex);
  
  // Determine insert position based on mouse position
  const rect = this.getBoundingClientRect();
  const midpoint = rect.left + rect.width / 2;
  let insertIndex = e.clientX < midpoint ? targetIndex : targetIndex + 1;
  
  // Adjust if dragging from before the target
  if (draggedTabIndex < targetIndex) {
    insertIndex--;
  }
  
  // Reorder the tabs
  if (draggedTabIndex !== insertIndex && insertIndex >= 0 && insertIndex <= state.openTabs.length) {
    const [movedTab] = state.openTabs.splice(draggedTabIndex, 1);
    state.openTabs.splice(insertIndex, 0, movedTab);
    renderTabs();
  }
  
  // Clean up
  this.classList.remove('drag-over', 'drag-over-left', 'drag-over-right');
}

function initTabBar() {
  const tabHomeBtn = document.getElementById('tabHomeBtn');
  const tabNewBtn = document.getElementById('tabNewBtn');
  const tabNewDropdown = document.getElementById('tabNewDropdown');
  const tabNewMenu = document.getElementById('tabNewMenu');
  const tabNewMenuList = document.getElementById('tabNewMenuList');
  const tabNewMenuMore = document.getElementById('tabNewMenuMore');
  
  if (tabHomeBtn) {
    tabHomeBtn.addEventListener('click', async () => {
      // Save current tab and sync to notebook before going home
      await saveAndSyncToNotebook();
      showGalleryView();
    });
  }
  
  if (tabNewBtn && tabNewDropdown) {
    tabNewBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      
      // Populate recent notes before showing
      populateRecentNotesMenu();
      
      // Toggle dropdown
      tabNewDropdown.classList.toggle('open');
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!tabNewDropdown.contains(e.target)) {
        tabNewDropdown.classList.remove('open');
      }
    });
  }
  
  if (tabNewMenuMore) {
    tabNewMenuMore.addEventListener('click', async () => {
      tabNewDropdown.classList.remove('open');
      await saveAndSyncToNotebook();
      showGalleryView();
    });
  }
}

function populateRecentNotesMenu() {
  const menuList = document.getElementById('tabNewMenuList');
  if (!menuList) return;
  
  // Get recent notebooks sorted by updatedAt, exclude already open tabs
  const openTabIds = state.openTabs.map(t => t.id);
  const recentNotebooks = state.notebooks
    .filter(n => !openTabIds.includes(n.id))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 5);
  
  if (recentNotebooks.length === 0) {
    menuList.innerHTML = '<div class="tab-new-menu-empty">No other notes available</div>';
    return;
  }
  
  menuList.innerHTML = recentNotebooks.map(notebook => {
    const emoji = notebook.cover?.emoji || '📄';
    const timeAgo = formatDate(notebook.updatedAt);
    
    return `
      <button class="tab-new-menu-item" data-id="${notebook.id}">
        <span class="item-emoji">${emoji}</span>
        <div class="item-info">
          <div class="item-name">${notebook.name}</div>
          <div class="item-date">${timeAgo}</div>
        </div>
      </button>
    `;
  }).join('');
  
  // Add click handlers
  menuList.querySelectorAll('.tab-new-menu-item').forEach(item => {
    item.addEventListener('click', () => {
      const dropdown = document.getElementById('tabNewDropdown');
      dropdown.classList.remove('open');
      openNotebook(item.dataset.id);
    });
  });
}

function initSidebar() {
  const sidebar = document.getElementById('sidebar');
  const toggle = document.getElementById('sidebarToggle');
  
  if (!sidebar || !toggle) return;
  
  // Load saved state
  const isCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
  if (isCollapsed) {
    sidebar.classList.add('collapsed');
  }
  
  toggle.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    localStorage.setItem('sidebarCollapsed', sidebar.classList.contains('collapsed'));
  });
}

function showGalleryView() {
  state.currentView = 'gallery';
  document.getElementById('galleryView').classList.remove('hidden');
  document.getElementById('editorView').classList.add('hidden');
  
  // Regenerate thumbnails for notebooks that have page data but no thumbnail
  regenerateMissingThumbnails();
  
  renderGallery();
}

// Regenerate thumbnails for notebooks missing them
async function regenerateMissingThumbnails() {
  let needsSave = false;
  
  for (const notebook of state.notebooks) {
    // If notebook has page data but no thumbnail, generate one
    const firstPageData = notebook.pages?.[0]?.data;
    const paperColor = notebook.paperSettings?.paperColor || 'light';
    if (firstPageData && firstPageData.length > 100 && (!notebook.thumbnail || notebook.thumbnail.length < 100)) {
      try {
        const thumb = await generateThumbnailFromPageData(firstPageData, paperColor);
        if (thumb) {
          notebook.thumbnail = thumb;
          needsSave = true;
        }
      } catch (e) {
        console.warn('Failed to generate thumbnail for', notebook.name);
      }
    }
  }
  
  if (needsSave) {
    saveGalleryData();
    renderGallery();
  }
}

function showEditorView() {
  state.currentView = 'editor';
  document.getElementById('galleryView').classList.add('hidden');
  document.getElementById('editorView').classList.remove('hidden');
  renderTabs();
}

// Create Notebook Modal
let currentCoverStyle = {
  type: 'color',
  value: '#007AFF',
  emoji: '📓',
  image: null
};

let currentPaperSettings = {
  size: 'letter',
  width: 816,
  height: 1056,
  orientation: 'portrait',
  paperColor: 'light',
  paperStyle: 'lined'
};

let currentNotePaperSettings = {
  size: 'letter',
  width: 816,
  height: 1056,
  orientation: 'portrait',
  paperColor: 'light',
  paperStyle: 'lined'
};

function initCreateNotebookModal() {
  const modal = document.getElementById('createNotebookModal');
  const closeBtn = document.getElementById('closeCreateNotebook');
  const cancelBtn = document.getElementById('cancelCreateNotebook');
  const confirmBtn = document.getElementById('confirmCreateNotebook');
  
  const closeModal = () => {
    modal.classList.remove('visible');
    resetCoverCustomizer();
  };
  
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  
  // Cover type tabs
  document.querySelectorAll('.cover-type-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cover-type-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.cover-type-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab + 'Panel').classList.add('active');
    });
  });
  
  // Color picker
  document.querySelectorAll('#notebookColorPicker .color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      clearAllCoverSelections();
      btn.classList.add('active');
      currentCoverStyle.type = 'color';
      currentCoverStyle.value = btn.dataset.color;
      updateCoverPreview();
    });
  });
  
  // Gradient picker
  document.querySelectorAll('.gradient-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      clearAllCoverSelections();
      btn.classList.add('active');
      currentCoverStyle.type = 'gradient';
      currentCoverStyle.value = btn.dataset.gradient;
      updateCoverPreview();
    });
  });
  
  // Pattern picker
  document.querySelectorAll('.pattern-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      clearAllCoverSelections();
      btn.classList.add('active');
      currentCoverStyle.type = 'pattern';
      currentCoverStyle.value = btn.dataset.pattern;
      currentCoverStyle.patternColor = btn.dataset.color;
      updateCoverPreview();
    });
  });
  
  // Image upload
  const imageUploadArea = document.getElementById('imageUploadArea');
  const coverImageInput = document.getElementById('coverImageInput');
  
  imageUploadArea.addEventListener('click', () => coverImageInput.click());
  imageUploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    imageUploadArea.classList.add('dragover');
  });
  imageUploadArea.addEventListener('dragleave', () => {
    imageUploadArea.classList.remove('dragover');
  });
  imageUploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    imageUploadArea.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleCoverImage(file);
    }
  });
  
  coverImageInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleCoverImage(file);
  });
  
  // Icon/Emoji picker
  document.querySelectorAll('.icon-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.icon-swatch').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentCoverStyle.emoji = btn.dataset.emoji;
      updateCoverPreview();
    });
  });
  
  // Paper Size selector
  document.querySelectorAll('.paper-size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.paper-size-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPaperSettings.size = btn.dataset.size;
      currentPaperSettings.width = parseInt(btn.dataset.width);
      currentPaperSettings.height = parseInt(btn.dataset.height);
      // Swap if landscape
      if (currentPaperSettings.orientation === 'landscape') {
        [currentPaperSettings.width, currentPaperSettings.height] = [currentPaperSettings.height, currentPaperSettings.width];
      }
    });
  });
  
  // Orientation selector
  document.querySelectorAll('.orientation-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const wasLandscape = currentPaperSettings.orientation === 'landscape';
      const isLandscape = btn.dataset.orientation === 'landscape';
      
      document.querySelectorAll('.orientation-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPaperSettings.orientation = btn.dataset.orientation;
      
      // Swap dimensions if orientation changed
      if (wasLandscape !== isLandscape) {
        [currentPaperSettings.width, currentPaperSettings.height] = [currentPaperSettings.height, currentPaperSettings.width];
      }
    });
  });
  
  // Paper Color selector
  document.querySelectorAll('.paper-color-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.paper-color-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPaperSettings.paperColor = btn.dataset.paperColor;
    });
  });
  
  // Paper Style selector
  document.querySelectorAll('.paper-style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.paper-style-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPaperSettings.paperStyle = btn.dataset.paperStyle;
    });
  });
  
  confirmBtn.addEventListener('click', () => {
    const name = document.getElementById('notebookNameInput').value.trim() || 'Untitled Notebook';
    const folderId = document.getElementById('notebookFolderSelect').value || null;
    const labelIds = Array.from(document.querySelectorAll('#notebookLabelSelector .label-chip.selected'))
      .map(chip => chip.dataset.id);
    
    const notebook = {
      id: generateId(),
      name,
      cover: { ...currentCoverStyle },
      paperSettings: { ...currentPaperSettings },
      folderId,
      labelIds,
      favorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: [{ id: generateId(), name: 'Untitled Page', data: null, textItems: [] }]
    };
    
    state.notebooks.push(notebook);
    saveGalleryData();
    renderGallery();
    closeModal();
    
    // Clear form
    document.getElementById('notebookNameInput').value = '';
  });
}

function clearAllCoverSelections() {
  document.querySelectorAll('#notebookColorPicker .color-swatch').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.gradient-swatch').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.pattern-swatch').forEach(b => b.classList.remove('active'));
}

function handleCoverImage(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    clearAllCoverSelections();
    currentCoverStyle.type = 'image';
    currentCoverStyle.image = e.target.result;
    updateCoverPreview();
    
    // Update upload area
    const uploadArea = document.getElementById('imageUploadArea');
    uploadArea.classList.add('has-image');
    uploadArea.innerHTML = `<img src="${e.target.result}" alt="Cover">`;
  };
  reader.readAsDataURL(file);
}

function updateCoverPreview() {
  const preview = document.getElementById('coverPreview');
  const emojiPreview = document.getElementById('coverEmojiPreview');
  
  if (!preview) return;
  
  // Update emoji
  if (emojiPreview) {
    emojiPreview.textContent = currentCoverStyle.emoji;
  }
  
  // Reset pattern classes and inline styles
  preview.className = 'cover-preview-card';
  preview.style.backgroundImage = '';
  
  // Update background
  switch (currentCoverStyle.type) {
    case 'color':
      preview.style.background = currentCoverStyle.value;
      break;
    case 'gradient':
      preview.style.background = currentCoverStyle.value;
      break;
    case 'pattern':
      preview.style.backgroundColor = currentCoverStyle.patternColor;
      preview.classList.add('pattern-' + currentCoverStyle.value);
      break;
    case 'image':
      preview.style.background = `url(${currentCoverStyle.image}) center/cover`;
      break;
  }
}

function getPatternCSS(pattern, color) {
  const patterns = {
    dots: `radial-gradient(circle, ${color} 2px, transparent 2px), ${color}15`,
    grid: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px), ${color}15`,
    lines: `repeating-linear-gradient(45deg, ${color}, ${color} 2px, ${color}15 2px, ${color}15 8px)`,
    waves: `radial-gradient(ellipse at 50% 0%, transparent 70%, ${color} 70%, ${color} 73%, transparent 73%), radial-gradient(ellipse at 50% 100%, transparent 70%, ${color} 70%, ${color} 73%, transparent 73%), ${color}15`,
    zigzag: `linear-gradient(135deg, ${color} 25%, transparent 25%) -10px 0, linear-gradient(225deg, ${color} 25%, transparent 25%) -10px 0, linear-gradient(315deg, ${color} 25%, transparent 25%), linear-gradient(45deg, ${color} 25%, transparent 25%), ${color}15`,
    circles: `radial-gradient(circle, transparent 40%, ${color} 40%, ${color} 50%, transparent 50%), ${color}15`
  };
  return patterns[pattern] || color;
}

function resetCoverCustomizer() {
  currentCoverStyle = {
    type: 'color',
    value: '#007AFF',
    emoji: '📓',
    image: null
  };
  
  currentPaperSettings = {
    size: 'letter',
    width: 816,
    height: 1056,
    orientation: 'portrait',
    paperColor: 'light',
    paperStyle: 'lined'
  };
  
  // Reset tabs
  document.querySelectorAll('.cover-type-tab').forEach((t, i) => t.classList.toggle('active', i === 0));
  document.querySelectorAll('.cover-type-panel').forEach((p, i) => p.classList.toggle('active', i === 0));
  
  // Reset selections
  clearAllCoverSelections();
  const firstColor = document.querySelector('#notebookColorPicker .color-swatch');
  if (firstColor) firstColor.classList.add('active');
  document.querySelectorAll('.icon-swatch').forEach((e, i) => e.classList.toggle('active', i === 0));
  
  // Reset paper settings UI
  document.querySelectorAll('.paper-size-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.orientation-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.paper-color-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.paper-style-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  
  // Reset name input
  const nameInput = document.getElementById('notebookNameInput');
  if (nameInput) nameInput.value = 'My Notebook';
  
  // Reset image upload
  const uploadArea = document.getElementById('imageUploadArea');
  if (uploadArea) {
    uploadArea.classList.remove('has-image');
    uploadArea.innerHTML = `
      <input type="file" id="coverImageInput" accept="image/*" hidden>
      <div class="upload-placeholder">
        <span class="upload-icon">📷</span>
        <span>Click or drag to upload</span>
      </div>
    `;
    
    // Re-attach event listeners
    const newInput = document.getElementById('coverImageInput');
    uploadArea.addEventListener('click', () => newInput?.click());
    newInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleCoverImage(file);
    });
  }
  
  updateCoverPreview();
}

function showCreateNotebookModal() {
  const modal = document.getElementById('createNotebookModal');
  
  // Populate folder select
  const select = document.getElementById('notebookFolderSelect');
  select.innerHTML = '<option value="">No folder</option>' + 
    state.folders.map(f => `<option value="${f.id}">${f.icon} ${f.name}</option>`).join('');
  
  // Populate labels
  const labelSelector = document.getElementById('notebookLabelSelector');
  labelSelector.innerHTML = state.labels.map(l => `
    <div class="label-chip" data-id="${l.id}">
      <span class="chip-dot" style="background:${l.color}"></span>
      ${l.name}
    </div>
  `).join('');
  
  labelSelector.querySelectorAll('.label-chip').forEach(chip => {
    chip.addEventListener('click', () => chip.classList.toggle('selected'));
  });
  
  modal.classList.add('visible');
  document.getElementById('notebookNameInput').focus();
}

function showCreateNoteModal() {
  const modal = document.getElementById('createNoteModal');
  
  // Reset paper settings
  currentNotePaperSettings = {
    size: 'letter',
    width: 816,
    height: 1056,
    orientation: 'portrait',
    paperColor: 'light',
    paperStyle: 'lined'
  };
  
  // Reset UI
  document.querySelectorAll('.note-size-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.note-orientation-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.note-color-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  document.querySelectorAll('.note-style-btn').forEach((e, i) => e.classList.toggle('active', i === 0));
  
  // Reset name input
  const nameInput = document.getElementById('noteNameInput');
  if (nameInput) nameInput.value = 'My Note';
  
  modal.classList.add('visible');
  nameInput.focus();
}

function initCreateNoteModal() {
  const modal = document.getElementById('createNoteModal');
  const closeBtn = document.getElementById('closeCreateNote');
  const cancelBtn = document.getElementById('cancelCreateNote');
  const confirmBtn = document.getElementById('confirmCreateNote');
  
  const closeModal = () => {
    modal.classList.remove('visible');
  };
  
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  
  // Paper Size selector
  document.querySelectorAll('.note-size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.note-size-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNotePaperSettings.size = btn.dataset.size;
      currentNotePaperSettings.width = parseInt(btn.dataset.width);
      currentNotePaperSettings.height = parseInt(btn.dataset.height);
      // Swap if landscape
      if (currentNotePaperSettings.orientation === 'landscape') {
        [currentNotePaperSettings.width, currentNotePaperSettings.height] = [currentNotePaperSettings.height, currentNotePaperSettings.width];
      }
    });
  });
  
  // Orientation selector
  document.querySelectorAll('.note-orientation-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const wasLandscape = currentNotePaperSettings.orientation === 'landscape';
      const isLandscape = btn.dataset.orientation === 'landscape';
      
      document.querySelectorAll('.note-orientation-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNotePaperSettings.orientation = btn.dataset.orientation;
      
      // Swap dimensions if orientation changed
      if (wasLandscape !== isLandscape) {
        [currentNotePaperSettings.width, currentNotePaperSettings.height] = [currentNotePaperSettings.height, currentNotePaperSettings.width];
      }
    });
  });
  
  // Paper Color selector
  document.querySelectorAll('.note-color-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.note-color-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNotePaperSettings.paperColor = btn.dataset.paperColor;
    });
  });
  
  // Paper Style selector
  document.querySelectorAll('.note-style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.note-style-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNotePaperSettings.paperStyle = btn.dataset.paperStyle;
    });
  });
  
  // Create note
  confirmBtn.addEventListener('click', () => {
    const name = document.getElementById('noteNameInput').value.trim() || 'My Note';
    
    const notebook = {
      id: generateId(),
      name,
      cover: {
        type: 'color',
        value: '#64D2FF',
        emoji: '📄'
      },
      paperSettings: { ...currentNotePaperSettings },
      folderId: null,
      labelIds: [],
      favorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: [{ id: generateId(), name: 'Page 1', data: null, textItems: [] }]
    };
    
    state.notebooks.push(notebook);
    saveGalleryData();
    
    closeModal();
    
    // Open the new note immediately
    openNotebook(notebook.id);
  });
}

// Create Folder Modal
function initCreateFolderModal() {
  const modal = document.getElementById('createFolderModal');
  const closeBtn = document.getElementById('closeCreateFolder');
  const cancelBtn = document.getElementById('cancelCreateFolder');
  const confirmBtn = document.getElementById('confirmCreateFolder');
  
  const closeModal = () => modal.classList.remove('visible');
  
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  
  // Icon picker
  document.querySelectorAll('#folderIconPicker .icon-option').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#folderIconPicker .icon-option').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  
  confirmBtn.addEventListener('click', () => {
    const name = document.getElementById('folderNameInput').value.trim() || 'New Folder';
    const icon = document.querySelector('#folderIconPicker .icon-option.active')?.dataset.icon || '📁';
    
    state.folders.push({
      id: generateId(),
      name,
      icon
    });
    
    saveGalleryData();
    renderFolderList();
    closeModal();
    document.getElementById('folderNameInput').value = '';
  });
}

function showCreateFolderModal() {
  document.getElementById('createFolderModal').classList.add('visible');
  document.getElementById('folderNameInput').focus();
}

// Create Label Modal
function initCreateLabelModal() {
  const modal = document.getElementById('createLabelModal');
  const closeBtn = document.getElementById('closeCreateLabel');
  const cancelBtn = document.getElementById('cancelCreateLabel');
  const confirmBtn = document.getElementById('confirmCreateLabel');
  
  const closeModal = () => modal.classList.remove('visible');
  
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  
  // Color picker
  document.querySelectorAll('#labelColorPicker .color-option').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#labelColorPicker .color-option').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  
  confirmBtn.addEventListener('click', () => {
    const name = document.getElementById('labelNameInput').value.trim() || 'New Label';
    const color = document.querySelector('#labelColorPicker .color-option.active')?.dataset.color || '#007AFF';
    
    state.labels.push({
      id: generateId(),
      name,
      color
    });
    
    saveGalleryData();
    renderLabelList();
    closeModal();
    document.getElementById('labelNameInput').value = '';
  });
}

function showCreateLabelModal() {
  document.getElementById('createLabelModal').classList.add('visible');
  document.getElementById('labelNameInput').focus();
}

// Quick Note - creates a simple notebook with one page and opens it immediately
function createQuickNote() {
  const notebook = {
    id: generateId(),
    name: 'Quick Note',
    color: '#64D2FF',
    folderId: null,
    labelIds: [],
    favorite: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pages: [{ id: generateId(), name: 'Page 1', data: null, textItems: [] }]
  };
  
  state.notebooks.push(notebook);
  saveGalleryData();
  
  // Open the new note immediately
  openNotebook(notebook.id);
}

// Import Modal
function showImportDialog() {
  const modal = document.getElementById('importModal');
  if (modal) {
    modal.classList.add('visible');
    initImportModal();
  }
}

function initImportModal() {
  const modal = document.getElementById('importModal');
  const closeBtn = document.getElementById('closeImportModal');
  const importPdfOption = document.getElementById('importPdfOption');
  const importImageOption = document.getElementById('importImageOption');
  const importImageAsPageOption = document.getElementById('importImageAsPageOption');
  const importPdfInput = document.getElementById('importPdfInput');
  const importImageInput = document.getElementById('importImageInput');
  const importImageAsPageInput = document.getElementById('importImageAsPageInput');
  
  // Close modal
  if (closeBtn) {
    closeBtn.onclick = () => modal.classList.remove('visible');
  }
  modal.onclick = (e) => {
    if (e.target === modal) modal.classList.remove('visible');
  };
  
  // PDF import
  if (importPdfOption) {
    importPdfOption.onclick = () => importPdfInput.click();
  }
  if (importPdfInput) {
    importPdfInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        await importPdfAsPages(file);
        modal.classList.remove('visible');
        importPdfInput.value = '';
      }
    };
  }
  
  // Image import as draggable object
  if (importImageOption) {
    importImageOption.onclick = () => importImageInput.click();
  }
  if (importImageInput) {
    importImageInput.onchange = async (e) => {
      const files = Array.from(e.target.files);
      if (files.length > 0) {
        await importImagesAsObjects(files);
        modal.classList.remove('visible');
        importImageInput.value = '';
      }
    };
  }
  
  // Image import as full pages
  if (importImageAsPageOption) {
    importImageAsPageOption.onclick = () => importImageAsPageInput.click();
  }
  if (importImageAsPageInput) {
    importImageAsPageInput.onchange = async (e) => {
      const files = Array.from(e.target.files);
      if (files.length > 0) {
        await importImagesAsPages(files);
        modal.classList.remove('visible');
        importImageAsPageInput.value = '';
      }
    };
  }
}

// Import PDF as pages
async function importPdfAsPages(file) {
  const progressEl = document.getElementById('importProgress');
  const progressText = document.getElementById('importProgressText');
  const progressFill = document.getElementById('importProgressFill');
  
  try {
    // Show progress
    progressEl?.classList.remove('hidden');
    progressText.textContent = 'Loading PDF...';
    progressFill.style.width = '10%';
    
    // Set PDF.js worker
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    
    // Load PDF
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const numPages = pdf.numPages;
    
    progressText.textContent = `Converting ${numPages} pages...`;
    progressFill.style.width = '20%';
    
    const pages = [];
    
    for (let i = 1; i <= numPages; i++) {
      const page = await pdf.getPage(i);
      const scale = 2; // Higher scale for better quality
      const viewport = page.getViewport({ scale });
      
      // Create canvas for this page
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      // Render page
      await page.render({
        canvasContext: ctx,
        viewport: viewport
      }).promise;
      
      // Convert to data URL
      const dataUrl = canvas.toDataURL('image/png');
      
      pages.push({
        id: generateId(),
        name: `Page ${i}`,
        data: dataUrl,
        textItems: [],
        imageObjects: [],
        graphObjects: []
      });
      
      // Update progress
      const progress = 20 + (i / numPages) * 70;
      progressFill.style.width = `${progress}%`;
      progressText.textContent = `Converting page ${i} of ${numPages}...`;
    }
    
    // Create notebook with all pages
    const notebook = {
      id: generateId(),
      name: file.name.replace('.pdf', ''),
      color: '#FF3B30',
      cover: { emoji: '📄' },
      folderId: null,
      labelIds: [],
      favorite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pages: pages
    };
    
    state.notebooks.push(notebook);
    saveGalleryData();
    
    progressFill.style.width = '100%';
    progressText.textContent = 'Import complete!';
    
    setTimeout(() => {
      progressEl?.classList.add('hidden');
      progressFill.style.width = '0%';
      
      if (state.currentView === 'gallery') {
        renderGallery();
      }
      
      showToast(`Imported ${numPages} pages from PDF!`);
      
      // Open the imported notebook
      openNotebook(notebook.id);
    }, 500);
    
  } catch (error) {
    console.error('PDF import error:', error);
    progressEl?.classList.add('hidden');
    showToast('Error importing PDF: ' + error.message);
  }
}

// Import images as draggable objects on current page
async function importImagesAsObjects(files) {
  // Make sure we're in editor view with an active notebook
  if (state.currentView !== 'editor' || !state.activeTabId) {
    showToast('Please open a notebook first to add images');
    return;
  }
  
  const progressEl = document.getElementById('importProgress');
  const progressText = document.getElementById('importProgressText');
  const progressFill = document.getElementById('importProgressFill');
  
  progressEl?.classList.remove('hidden');
  progressText.textContent = `Importing ${files.length} image(s)...`;
  
  let offsetX = 50;
  let offsetY = 50;
  
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    
    try {
      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImage(dataUrl);
      
      // Calculate size (max 400px width/height, maintain aspect ratio)
      let width = img.width;
      let height = img.height;
      const maxSize = 400;
      
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = (height / width) * maxSize;
          width = maxSize;
        } else {
          width = (width / height) * maxSize;
          height = maxSize;
        }
      }
      
      // Create image object
      const imageObject = {
        id: 'img-' + Date.now() + '-' + i,
        type: 'image',
        x: offsetX,
        y: offsetY,
        width: width,
        height: height,
        originalWidth: img.width,
        originalHeight: img.height,
        data: dataUrl
      };
      
      // Add to current page's image objects
      state.imageObjects.push(imageObject);
      
      // Offset for next image
      offsetX += 30;
      offsetY += 30;
      
      // Update progress
      const progress = ((i + 1) / files.length) * 100;
      progressFill.style.width = `${progress}%`;
      
    } catch (error) {
      console.error('Error importing image:', error);
    }
  }
  
  // Save to current page
  if (state.pages[state.currentPage]) {
    state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  }
  
  // Redraw canvas with images
  redrawCanvasWithImages();
  
  progressEl?.classList.add('hidden');
  progressFill.style.width = '0%';
  
  showToast(`Added ${files.length} image(s) to page!`);
}

// Import images as full pages
async function importImagesAsPages(files) {
  const progressEl = document.getElementById('importProgress');
  const progressText = document.getElementById('importProgressText');
  const progressFill = document.getElementById('importProgressFill');
  
  progressEl?.classList.remove('hidden');
  progressText.textContent = `Importing ${files.length} image(s)...`;
  
  const pages = [];
  
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    
    try {
      const dataUrl = await readFileAsDataURL(file);
      
      pages.push({
        id: generateId(),
        name: file.name.replace(/\.[^.]+$/, ''),
        data: dataUrl,
        textItems: [],
        imageObjects: [],
        graphObjects: []
      });
      
      const progress = ((i + 1) / files.length) * 100;
      progressFill.style.width = `${progress}%`;
      progressText.textContent = `Importing image ${i + 1} of ${files.length}...`;
      
    } catch (error) {
      console.error('Error importing image:', error);
    }
  }
  
  // Create notebook with all images as pages
  const notebook = {
    id: generateId(),
    name: files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : 'Imported Images',
    color: '#FF9500',
    cover: { emoji: '🖼️' },
    folderId: null,
    labelIds: [],
    favorite: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pages: pages
  };
  
  state.notebooks.push(notebook);
  saveGalleryData();
  
  progressEl?.classList.add('hidden');
  progressFill.style.width = '0%';
  
  if (state.currentView === 'gallery') {
    renderGallery();
  }
  
  showToast(`Imported ${files.length} image(s) as pages!`);
  openNotebook(notebook.id);
}

// Helper: Read file as data URL
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Helper: Load image from URL
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Redraw canvas with image objects
function redrawCanvasWithImages() {
  // First redraw the main canvas and graphs
  redrawCanvasWithGraphs();
  
  // Then draw image objects on the graph canvas (overlay)
  drawAllImageObjects();
}

// Draw all image objects
function drawAllImageObjects() {
  if (!state.graphCtx) return;
  
  state.imageObjects.forEach(imgObj => {
    drawImageObject(imgObj, state.selectedImage?.id === imgObj.id);
  });
}

// Image cache for performance
const imageCache = new Map();

// Draw a single image object
function drawImageObject(imgObj, isSelected = false) {
  if (!state.graphCtx) return;
  
  const ctx = state.graphCtx;
  const pr = state.pixelRatio;
  const { x, y, width, height, data } = imgObj;
  
  ctx.save();
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  
  // Get or create cached image
  let img = imageCache.get(imgObj.id);
  if (!img) {
    img = new Image();
    img.src = data;
    imageCache.set(imgObj.id, img);
  }
  
  // Draw shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, width, height);
  ctx.shadowColor = 'transparent';
  
  // Draw image if loaded
  if (img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, width, height);
  }
  
  // Draw border
  ctx.strokeStyle = isSelected ? '#3b82f6' : '#e2e8f0';
  ctx.lineWidth = isSelected ? 2 : 1;
  ctx.strokeRect(x, y, width, height);
  
  // Draw resize handles and delete button if selected
  if (isSelected) {
    const handleSize = 8;
    ctx.fillStyle = '#3b82f6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    
    // Corners
    const handles = [
      { x: x, y: y },
      { x: x + width, y: y },
      { x: x, y: y + height },
      { x: x + width, y: y + height }
    ];
    
    handles.forEach(h => {
      ctx.beginPath();
      ctx.arc(h.x, h.y, handleSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    
    // Draw delete button (top-right, outside the image)
    const btnSize = 22;
    const btnX = x + width - btnSize / 2 + 5;
    const btnY = y - btnSize / 2 - 5;
    
    // Button background
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(btnX, btnY, btnSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // X icon
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const iconSize = 6;
    ctx.beginPath();
    ctx.moveTo(btnX - iconSize, btnY - iconSize);
    ctx.lineTo(btnX + iconSize, btnY + iconSize);
    ctx.moveTo(btnX + iconSize, btnY - iconSize);
    ctx.lineTo(btnX - iconSize, btnY + iconSize);
    ctx.stroke();
  }
  
  ctx.restore();
}

// Check if point is on an image object
function getImageObjectAtPoint(x, y) {
  for (let i = state.imageObjects.length - 1; i >= 0; i--) {
    const img = state.imageObjects[i];
    if (x >= img.x && x <= img.x + img.width &&
        y >= img.y && y <= img.y + img.height) {
      return img;
    }
  }
  return null;
}

// Get resize handle for image
function getImageResizeHandle(img, x, y) {
  const handleSize = 12;
  const handles = {
    'nw': { x: img.x, y: img.y },
    'ne': { x: img.x + img.width, y: img.y },
    'sw': { x: img.x, y: img.y + img.height },
    'se': { x: img.x + img.width, y: img.y + img.height }
  };
  
  for (const [name, pos] of Object.entries(handles)) {
    if (Math.abs(x - pos.x) < handleSize && Math.abs(y - pos.y) < handleSize) {
      return name;
    }
  }
  return null;
}

// Handle image object mouse interactions
function handleImageObjectMouseDown(x, y) {
  // Check for delete button click first
  if (state.selectedImage) {
    const img = state.selectedImage;
    const btnSize = 22;
    const btnX = img.x + img.width - btnSize / 2 + 5;
    const btnY = img.y - btnSize / 2 - 5;
    const dist = Math.sqrt((x - btnX) ** 2 + (y - btnY) ** 2);
    
    if (dist <= btnSize / 2 + 5) {
      // Clicked delete button
      deleteSelectedImage();
      return true;
    }
  }
  
  // Check for resize handle on selected image
  if (state.selectedImage) {
    const handle = getImageResizeHandle(state.selectedImage, x, y);
    if (handle) {
      state.isResizingImage = true;
      state.imageResizeHandle = handle;
      return true;
    }
  }
  
  // Check for image at point
  const img = getImageObjectAtPoint(x, y);
  if (img) {
    state.selectedImage = img;
    state.isDraggingImage = true;
    state.imageDragOffset = { x: x - img.x, y: y - img.y };
    redrawCanvasWithImages();
    return true;
  }
  
  // Clicked elsewhere - deselect
  if (state.selectedImage) {
    state.selectedImage = null;
    redrawCanvasWithImages();
  }
  
  return false;
}

function handleImageObjectMouseMove(x, y) {
  // Resize
  if (state.isResizingImage && state.selectedImage) {
    const img = state.selectedImage;
    const aspectRatio = img.originalWidth / img.originalHeight;
    
    switch (state.imageResizeHandle) {
      case 'se':
        img.width = Math.max(50, x - img.x);
        img.height = img.width / aspectRatio;
        break;
      case 'sw':
        const newWidthSW = Math.max(50, img.x + img.width - x);
        img.x = x;
        img.width = newWidthSW;
        img.height = img.width / aspectRatio;
        break;
      case 'ne':
        img.width = Math.max(50, x - img.x);
        const newHeightNE = img.width / aspectRatio;
        img.y = img.y + img.height - newHeightNE;
        img.height = newHeightNE;
        break;
      case 'nw':
        const newWidthNW = Math.max(50, img.x + img.width - x);
        const newHeightNW = newWidthNW / aspectRatio;
        img.x = img.x + img.width - newWidthNW;
        img.y = img.y + img.height - newHeightNW;
        img.width = newWidthNW;
        img.height = newHeightNW;
        break;
    }
    
    redrawCanvasWithImages();
    return true;
  }
  
  // Drag
  if (state.isDraggingImage && state.selectedImage) {
    state.selectedImage.x = x - state.imageDragOffset.x;
    state.selectedImage.y = y - state.imageDragOffset.y;
    redrawCanvasWithImages();
    return true;
  }
  
  // Cursor change
  if (state.selectedImage) {
    const handle = getImageResizeHandle(state.selectedImage, x, y);
    if (handle) {
      const cursors = { 'nw': 'nwse-resize', 'ne': 'nesw-resize', 'sw': 'nesw-resize', 'se': 'nwse-resize' };
      state.canvas.style.cursor = cursors[handle];
      return true;
    }
  }
  
  const img = getImageObjectAtPoint(x, y);
  if (img) {
    state.canvas.style.cursor = 'move';
    return true;
  }
  
  return false;
}

function handleImageObjectMouseUp() {
  if (state.isResizingImage || state.isDraggingImage) {
    state.isResizingImage = false;
    state.isDraggingImage = false;
    
    // Save to page
    if (state.pages[state.currentPage]) {
      state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
    }
    
    return true;
  }
  return false;
}

// Delete selected image
function deleteSelectedImage() {
  if (!state.selectedImage) return;
  
  const idx = state.imageObjects.findIndex(i => i.id === state.selectedImage.id);
  if (idx !== -1) {
    state.imageObjects.splice(idx, 1);
    imageCache.delete(state.selectedImage.id);
    state.selectedImage = null;
    
    // Save to page
    if (state.pages[state.currentPage]) {
      state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
    }
    
    redrawCanvasWithImages();
    saveHistory();
  }
}

// ========================================
// Canvas Functions
// ========================================

function initCanvas() {
  state.canvas = document.getElementById('drawingCanvas');
  state.ctx = state.canvas.getContext('2d', { 
    willReadFrequently: true,
    alpha: true // Enable transparency for CSS background to show through
  });
  
  // Initialize graph overlay canvas
  state.graphCanvas = document.getElementById('graphCanvas');
  if (state.graphCanvas) {
    state.graphCtx = state.graphCanvas.getContext('2d', { alpha: true });
  }
  
  // Set canvas size with HiDPI support
  resizeCanvas();
  window.addEventListener('resize', debounce(resizeCanvas, 250));
  
  // Drawing events - Mouse
  state.canvas.addEventListener('mousedown', startDrawing);
  state.canvas.addEventListener('mousemove', draw);
  state.canvas.addEventListener('mouseup', stopDrawing);
  state.canvas.addEventListener('mouseout', stopDrawing);
  
  // Drawing events - Touch (with pinch-to-zoom support)
  state.canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
  state.canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
  state.canvas.addEventListener('touchend', handleTouchEnd);
  state.canvas.addEventListener('touchcancel', handleTouchEnd);
  
  // Zoom events - Mouse wheel / Trackpad
  const canvasContainer = document.getElementById('canvasContainer');
  canvasContainer.addEventListener('wheel', handleWheelZoom, { passive: false });
  
  // Prevent browser's native zoom in the entire editor view
  const editorView = document.getElementById('editorView');
  editorView.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
    }
  }, { passive: false });
  
  // Initial canvas state
  clearCanvas(false);
  saveHistory();
}

function resizeCanvas() {
  const container = document.getElementById('pagePaper');
  
  // Get device pixel ratio for HiDPI/Retina displays
  state.pixelRatio = Math.min(window.devicePixelRatio || 1, 2); // Cap at 2x
  
  // Set actual canvas size (scaled up for high DPI)
  // Note: Setting canvas width/height resets the context state including transforms
  state.canvas.width = state.canvasWidth * state.pixelRatio;
  state.canvas.height = state.canvasHeight * state.pixelRatio;
  
  // Set display size via CSS
  state.canvas.style.width = state.canvasWidth + 'px';
  state.canvas.style.height = state.canvasHeight + 'px';
  container.style.width = state.canvasWidth + 'px';
  container.style.height = state.canvasHeight + 'px';
  
  // Also resize graph canvas
  if (state.graphCanvas) {
    state.graphCanvas.width = state.canvasWidth * state.pixelRatio;
    state.graphCanvas.height = state.canvasHeight * state.pixelRatio;
    state.graphCanvas.style.width = state.canvasWidth + 'px';
    state.graphCanvas.style.height = state.canvasHeight + 'px';
  }
  
  // Apply HiDPI scaling - setTransform is absolute (not cumulative like scale)
  applyCanvasScale();
  
  // Restore canvas content after resize
  if (state.pages && state.pages[state.currentPage]?.data) {
    const img = new Image();
    img.onload = () => {
      // Make sure scale is still applied
      applyCanvasScale();
      state.ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
    };
    img.src = state.pages[state.currentPage].data;
  }
}

function applyCanvasScale() {
  // Apply HiDPI scaling using setTransform (absolute, not cumulative)
  state.ctx.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  
  // Enable high-quality rendering
  state.ctx.imageSmoothingEnabled = true;
  state.ctx.imageSmoothingQuality = 'high';
}

// ========================================
// Drawing Functions
// ========================================

function startDrawing(e) {
  const now = Date.now();
  const pos = getCanvasPosition(e);
  
  // Prevent duplicate events (Surface Pen fires both touch and mouse events)
  // Block if similar position was just triggered within 200ms
  if (state.lastDrawStartTime && now - state.lastDrawStartTime < 200) {
    const dx = Math.abs(pos.x - (state.lastDrawStartPos?.x || 0));
    const dy = Math.abs(pos.y - (state.lastDrawStartPos?.y || 0));
    // If within 10 pixels, it's a duplicate
    if (dx < 10 && dy < 10) {
      return;
    }
  }
  state.lastDrawStartTime = now;
  state.lastDrawStartPos = { x: pos.x, y: pos.y };
  
  if (state.currentTool === 'text') {
    handleTextClick(e);
    return;
  }
  
  if (state.currentTool === 'select') {
    handleSelectClick(e);
    return;
  }
  
  if (state.currentTool === 'ai-select') {
    startAISelection(e);
    return;
  }
  
  if (state.currentTool === 'lasso') {
    // Check for image interaction first
    if (handleImageObjectMouseDown(pos.x, pos.y)) {
      return;
    }
    
    // Check for graph interaction
    if (handleGraphMouseDown(e)) {
      return;
    }
    startLasso(e);
    return;
  }
  
  state.isDrawing = true;
  
  // Debug: Log drawing position
  console.log('Drawing at (logical):', pos, 'zoom:', state.zoom, 'pixelRatio:', state.pixelRatio);
  
  state.lastX = pos.x;
  state.lastY = pos.y;
  state.lastTime = now;
  state.lastVelocity = 0;
  state.lastLineWidth = state.currentSize;
  
  // Initialize points array for smooth curves
  state.points = [{ x: pos.x, y: pos.y, time: now }];
  
  // Reset scratch detection for pen tools
  if (state.currentTool === 'pen' || state.currentTool === 'ballpoint') {
    state.scratchPoints = [{ x: pos.x, y: pos.y, time: now }];
    state.scratchDirectionChanges = 0;
    state.lastScratchDirection = null;
    state.scratchStartTime = now;
    state.isScratchErasing = false;
    state.scratchBounds = { minX: pos.x, minY: pos.y, maxX: pos.x, maxY: pos.y };
  }
  
  // For highlighter, save the current canvas state before drawing
  if (state.currentTool === 'highlighter') {
    state.highlighterBaseImage = new Image();
    state.highlighterBaseImage.src = state.canvas.toDataURL();
    
    // Clear the highlighter temp canvas for new stroke
    if (state.highlighterCanvas) {
      state.highlighterCtx.clearRect(0, 0, state.canvasWidth, state.canvasHeight);
    }
  }
  
  // Start new path for pen/ballpoint/highlighter
  if (state.currentTool === 'pen' || state.currentTool === 'ballpoint' || state.currentTool === 'highlighter') {
    state.ctx.beginPath();
    state.ctx.moveTo(pos.x, pos.y);
    
    // Initialize stroke timing and width
    state.strokeStartTime = now;
    state.lastLineWidth = state.currentSize * 0.5; // Start with medium width
    
    // No initial dot - will be drawn naturally as stroke progresses
  }
}

function draw(e) {
  if (state.currentTool === 'ai-select' && state.isAiSelecting) {
    updateAISelection(e);
    return;
  }
  
  // Handle image dragging/resizing
  if (state.currentTool === 'lasso' && (state.isDraggingImage || state.isResizingImage)) {
    const pos = getCanvasPosition(e);
    handleImageObjectMouseMove(pos.x, pos.y);
    return;
  }
  
  // Handle graph dragging/resizing
  if (state.currentTool === 'lasso' && (state.isDraggingGraph || state.isResizingGraph)) {
    handleGraphMouseMove(e);
    return;
  }
  
  if (state.currentTool === 'lasso' && (state.isLassoing || state.isMovingSelection || state.isResizingSelection)) {
    updateLasso(e);
    return;
  }
  
  // Update cursor for image, graph handles, and lasso selection
  if (state.currentTool === 'lasso' && !state.isLassoing && !state.isMovingSelection && !state.isResizingSelection) {
    const pos = getCanvasPosition(e);
    
    // Check if hovering over resize handle
    if (state.lassoSelection) {
      const handle = getLassoResizeHandle(pos, state.lassoSelection.bounds);
      if (handle) {
        const cursors = { nw: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', se: 'nwse-resize' };
        state.canvas.style.cursor = cursors[handle];
        return;
      }
      
      // Check if hovering inside selection - show move cursor
      if (isPointInPath(pos, state.lassoSelection.path)) {
        state.canvas.style.cursor = 'move';
        return;
      }
    }
    
    // Check image objects first
    if (!handleImageObjectMouseMove(pos.x, pos.y)) {
      // Then check graphs
      if (!handleGraphMouseMove(e)) {
        // Default crosshair cursor
        state.canvas.style.cursor = 'crosshair';
      }
    }
    return;
  }
  
  if (!state.isDrawing) return;
  
  const pos = getCanvasPosition(e);
  
  if (state.currentTool === 'pen') {
    // Check for scratch-to-erase gesture
    if (detectScratchGesture(pos)) {
      // We're in scratch erase mode - erase instead of draw
      scratchErase(pos);
    } else if (!state.isScratchErasing) {
      // Normal pen drawing (only if we haven't started scratch erasing)
      drawPenStroke(pos);
    }
  } else if (state.currentTool === 'ballpoint') {
    // Check for scratch-to-erase gesture
    if (detectScratchGesture(pos)) {
      scratchErase(pos);
    } else if (!state.isScratchErasing) {
      drawBallpointStroke(pos);
    }
  } else if (state.currentTool === 'highlighter') {
    drawHighlighterStroke(pos);
  } else if (state.currentTool === 'eraser') {
    erase(pos);
  }
  
  state.lastX = pos.x;
  state.lastY = pos.y;
}

function stopDrawing(e) {
  if (state.currentTool === 'ai-select' && state.isAiSelecting) {
    finishAISelection(e);
    return;
  }
  
  // Handle image drag/resize release
  if (state.currentTool === 'lasso' && (state.isDraggingImage || state.isResizingImage)) {
    handleImageObjectMouseUp();
    return;
  }
  
  // Handle graph drag/resize release
  if (state.currentTool === 'lasso' && (state.isDraggingGraph || state.isResizingGraph)) {
    handleGraphMouseUp();
    return;
  }
  
  if (state.currentTool === 'lasso' && (state.isLassoing || state.isMovingSelection || state.isResizingSelection)) {
    finishLasso(e);
    return;
  }
  
  if (state.isDrawing) {
    // If we were scratch erasing, finalize the erase
    if (state.isScratchErasing) {
      finishScratchErase();
    }
    
    // Finalize highlighter stroke
    if (state.currentTool === 'highlighter' && state.highlighterCanvas && state.points.length >= 1) {
      const ctx = state.highlighterCtx;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = state.currentColor;
      ctx.lineWidth = state.currentSize * 5;
      
      // Draw final segment to complete the stroke
      if (state.points.length >= 2) {
        const len = state.points.length;
        const p1 = state.points[len - 2];
        const p2 = state.points[len - 1];
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (state.points.length === 1) {
        // Single tap - draw a dot
        const p = state.points[0];
        ctx.fillStyle = state.currentColor;
        ctx.beginPath();
        ctx.arc(p.x, p.y, state.currentSize * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      
      // Restore base image
      if (state.highlighterBaseImage) {
        state.ctx.save();
        state.ctx.setTransform(1, 0, 0, 1, 0, 0);
        state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
        state.ctx.drawImage(state.highlighterBaseImage, 0, 0);
        state.ctx.restore();
      }
      
      // Composite the highlighter stroke with multiply blend
      state.ctx.save();
      state.ctx.globalAlpha = 0.35;
      state.ctx.globalCompositeOperation = 'multiply';
      state.ctx.drawImage(state.highlighterCanvas, 0, 0, state.canvasWidth, state.canvasHeight);
      state.ctx.restore();
      
      // Cleanup
      state.highlighterBaseImage = null;
      state.highlighterFramePending = false;
    }
    // Handle stroke ending
    else if (!state.isScratchErasing && (state.currentTool === 'pen' || state.currentTool === 'ballpoint')) {
      if (state.points.length === 1) {
        // Single tap - draw a dot
        const point = state.points[0];
        const dotSize = state.currentSize * 0.6;
        state.ctx.fillStyle = state.currentColor;
        state.ctx.beginPath();
        state.ctx.arc(point.x, point.y, dotSize / 2, 0, Math.PI * 2);
        state.ctx.fill();
      } else if (state.points.length >= 2) {
        // Draw final segment from last midpoint to end point
        const len = state.points.length;
        const p1 = state.points[len - 2];
        const p2 = state.points[len - 1];
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        
        state.ctx.lineCap = 'round';
        state.ctx.lineJoin = 'round';
        state.ctx.strokeStyle = state.currentColor;
        state.ctx.lineWidth = state.lastLineWidth;
        state.ctx.beginPath();
        state.ctx.moveTo(midX, midY);
        state.ctx.lineTo(p2.x, p2.y);
        state.ctx.stroke();
      }
    }
    
    state.isDrawing = false;
    state.ctx.beginPath();
    state.points = [];
    saveHistory();
    
    // Reset scratch state
    state.scratchPoints = [];
    state.isScratchErasing = false;
  }
}

function drawPenStroke(pos) {
  const now = Date.now();
  
  // Add point to array
  state.points.push({ x: pos.x, y: pos.y, time: now });
  
  // Calculate velocity for width
  const timeDelta = Math.max(now - state.lastTime, 1);
  const dx = pos.x - state.lastX;
  const dy = pos.y - state.lastY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const velocity = distance / timeDelta;
  
  // Smooth velocity
  const smoothVelocity = state.lastVelocity * 0.7 + velocity * 0.3;
  
  // Calculate width based on velocity
  const minWidth = state.currentSize * 0.5;
  const maxWidth = state.currentSize * 1.1;
  const velocityFactor = Math.min(smoothVelocity * 2, 1);
  const targetWidth = maxWidth - (velocityFactor * (maxWidth - minWidth));
  
  // Smooth width transition
  const lineWidth = state.lastLineWidth * 0.7 + targetWidth * 0.3;
  
  // Set drawing style
  state.ctx.lineCap = 'round';
  state.ctx.lineJoin = 'round';
  state.ctx.strokeStyle = state.currentColor;
  state.ctx.lineWidth = lineWidth;
  state.ctx.globalAlpha = 1;
  
  // Draw using quadratic bezier curves through midpoints
  if (state.points.length >= 2) {
    const len = state.points.length;
    const p1 = state.points[len - 2];
    const p2 = state.points[len - 1];
    
    // Calculate midpoint
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    
    state.ctx.beginPath();
    
    if (state.points.length === 2) {
      // First segment: line from start to midpoint
      state.ctx.moveTo(p1.x, p1.y);
      state.ctx.lineTo(midX, midY);
    } else {
      // Subsequent segments: curve from last midpoint through p1 to new midpoint
      const p0 = state.points[len - 3];
      const lastMidX = (p0.x + p1.x) / 2;
      const lastMidY = (p0.y + p1.y) / 2;
      
      state.ctx.moveTo(lastMidX, lastMidY);
      state.ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
    }
    
    state.ctx.stroke();
  }
  
  // Update state  
  state.lastTime = now;
  state.lastVelocity = smoothVelocity;
  state.lastLineWidth = lineWidth;
}

// Placeholder for stroke finishing (kept for compatibility)
function finishStrokeWithTaper() {
  // Strokes are drawn in real-time, nothing needed here
}

function drawBallpointStroke(pos) {
  const now = Date.now();
  
  // Add point to array
  state.points.push({ x: pos.x, y: pos.y, time: now });
  
  // Ballpoint has consistent width
  const lineWidth = state.currentSize * 0.8;
  
  // Set drawing style
  state.ctx.lineCap = 'round';
  state.ctx.lineJoin = 'round';
  state.ctx.strokeStyle = state.currentColor;
  state.ctx.lineWidth = lineWidth;
  state.ctx.globalAlpha = 0.95;
  
  // Draw using quadratic bezier curves through midpoints
  if (state.points.length >= 2) {
    const len = state.points.length;
    const p1 = state.points[len - 2];
    const p2 = state.points[len - 1];
    
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    
    state.ctx.beginPath();
    
    if (state.points.length === 2) {
      state.ctx.moveTo(p1.x, p1.y);
      state.ctx.lineTo(midX, midY);
    } else {
      const p0 = state.points[len - 3];
      const lastMidX = (p0.x + p1.x) / 2;
      const lastMidY = (p0.y + p1.y) / 2;
      
      state.ctx.moveTo(lastMidX, lastMidY);
      state.ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
    }
    
    state.ctx.stroke();
  }
  
  state.ctx.globalAlpha = 1;
  state.lastTime = now;
  state.lastLineWidth = lineWidth;
}

function drawHighlighterStroke(pos) {
  // Initialize temp canvas for highlighter if needed
  if (!state.highlighterCanvas) {
    state.highlighterCanvas = document.createElement('canvas');
    state.highlighterCanvas.width = state.canvas.width;
    state.highlighterCanvas.height = state.canvas.height;
    state.highlighterCtx = state.highlighterCanvas.getContext('2d');
    state.highlighterCtx.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  }
  
  // Add point to array
  state.points.push({ x: pos.x, y: pos.y });
  
  const ctx = state.highlighterCtx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = state.currentColor;
  ctx.lineWidth = state.currentSize * 5;
  ctx.globalAlpha = 1;
  
  // Use bezier curves for smooth highlighter strokes
  if (state.points.length >= 2) {
    const len = state.points.length;
    const p1 = state.points[len - 2];
    const p2 = state.points[len - 1];
    
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    
    ctx.beginPath();
    
    if (state.points.length === 2) {
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(midX, midY);
    } else {
      const p0 = state.points[len - 3];
      const lastMidX = (p0.x + p1.x) / 2;
      const lastMidY = (p0.y + p1.y) / 2;
      
      ctx.moveTo(lastMidX, lastMidY);
      ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
    }
    
    ctx.stroke();
  }
  
  // Update main canvas preview (throttled for performance)
  if (!state.highlighterFramePending) {
    state.highlighterFramePending = true;
    requestAnimationFrame(() => {
      if (state.highlighterBaseImage && state.highlighterBaseImage.complete) {
        state.ctx.save();
        state.ctx.setTransform(1, 0, 0, 1, 0, 0);
        state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
        state.ctx.drawImage(state.highlighterBaseImage, 0, 0);
        state.ctx.restore();
        
        // Overlay highlighter with multiply blend
        state.ctx.save();
        state.ctx.globalAlpha = 0.35;
        state.ctx.globalCompositeOperation = 'multiply';
        state.ctx.drawImage(state.highlighterCanvas, 0, 0, state.canvasWidth, state.canvasHeight);
        state.ctx.restore();
      }
      state.highlighterFramePending = false;
    });
  }
  
  state.lastX = pos.x;
  state.lastY = pos.y;
}

function erase(pos) {
  state.ctx.globalCompositeOperation = 'destination-out';
  state.ctx.beginPath();
  state.ctx.arc(pos.x, pos.y, state.currentSize * 3, 0, Math.PI * 2);
  state.ctx.fill();
  state.ctx.globalCompositeOperation = 'source-over';
}

// Scratch-to-erase detection
function detectScratchGesture(pos) {
  const now = Date.now();
  
  // Add current point
  state.scratchPoints.push({ x: pos.x, y: pos.y, time: now });
  
  // Update bounds
  state.scratchBounds.minX = Math.min(state.scratchBounds.minX, pos.x);
  state.scratchBounds.minY = Math.min(state.scratchBounds.minY, pos.y);
  state.scratchBounds.maxX = Math.max(state.scratchBounds.maxX, pos.x);
  state.scratchBounds.maxY = Math.max(state.scratchBounds.maxY, pos.y);
  
  // Keep only recent points (last 500ms)
  state.scratchPoints = state.scratchPoints.filter(p => now - p.time < 500);
  
  // Need at least 3 points to detect direction changes
  if (state.scratchPoints.length < 3) return state.isScratchErasing;
  
  // Calculate current direction
  const prev = state.scratchPoints[state.scratchPoints.length - 2];
  const dx = pos.x - prev.x;
  const dy = pos.y - prev.y;
  
  // Determine primary direction (horizontal or vertical movement)
  const isHorizontal = Math.abs(dx) > Math.abs(dy);
  const currentDirection = isHorizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  
  // Check for direction change
  if (state.lastScratchDirection && state.lastScratchDirection !== currentDirection) {
    // Only count significant direction changes (opposite directions)
    const isOpposite = 
      (state.lastScratchDirection === 'left' && currentDirection === 'right') ||
      (state.lastScratchDirection === 'right' && currentDirection === 'left') ||
      (state.lastScratchDirection === 'up' && currentDirection === 'down') ||
      (state.lastScratchDirection === 'down' && currentDirection === 'up');
    
    if (isOpposite) {
      state.scratchDirectionChanges++;
    }
  }
  
  state.lastScratchDirection = currentDirection;
  
  // Calculate speed (pixels per millisecond)
  const timeDelta = now - state.scratchStartTime;
  const totalDistance = calculateTotalDistance(state.scratchPoints);
  const speed = timeDelta > 0 ? totalDistance / timeDelta : 0;
  
  // Scratch detection criteria:
  // - At least 3 direction changes (back and forth motion)
  // - Fast movement (speed > 0.5 pixels/ms)
  // - Within a short time window
  const isScratch = state.scratchDirectionChanges >= 3 && speed > 0.3 && timeDelta < 1000;
  
  if (isScratch && !state.isScratchErasing) {
    state.isScratchErasing = true;
    // Show visual feedback
    showScratchFeedback();
  }
  
  return state.isScratchErasing;
}

function calculateTotalDistance(points) {
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i-1].x;
    const dy = points[i].y - points[i-1].y;
    distance += Math.sqrt(dx * dx + dy * dy);
  }
  return distance;
}

function scratchErase(pos) {
  // Erase with a larger brush during scratch
  const eraseSize = state.currentSize * 5;
  
  state.ctx.globalCompositeOperation = 'destination-out';
  state.ctx.beginPath();
  state.ctx.arc(pos.x, pos.y, eraseSize, 0, Math.PI * 2);
  state.ctx.fill();
  state.ctx.globalCompositeOperation = 'source-over';
  
  // Also erase along the path between last position and current
  state.ctx.globalCompositeOperation = 'destination-out';
  state.ctx.lineCap = 'round';
  state.ctx.lineJoin = 'round';
  state.ctx.lineWidth = eraseSize * 2;
  state.ctx.beginPath();
  state.ctx.moveTo(state.lastX, state.lastY);
  state.ctx.lineTo(pos.x, pos.y);
  state.ctx.stroke();
  state.ctx.globalCompositeOperation = 'source-over';
}

function finishScratchErase() {
  // Clear any remaining ink in the scratch bounds with some padding
  const padding = 10;
  const bounds = state.scratchBounds;
  
  if (bounds.minX !== Infinity) {
    state.ctx.globalCompositeOperation = 'destination-out';
    state.ctx.beginPath();
    
    // Create a rounded rectangle path for the erased area
    const x = bounds.minX - padding;
    const y = bounds.minY - padding;
    const width = bounds.maxX - bounds.minX + padding * 2;
    const height = bounds.maxY - bounds.minY + padding * 2;
    const radius = 10;
    
    state.ctx.moveTo(x + radius, y);
    state.ctx.lineTo(x + width - radius, y);
    state.ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    state.ctx.lineTo(x + width, y + height - radius);
    state.ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    state.ctx.lineTo(x + radius, y + height);
    state.ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    state.ctx.lineTo(x, y + radius);
    state.ctx.quadraticCurveTo(x, y, x + radius, y);
    state.ctx.closePath();
    state.ctx.fill();
    
    state.ctx.globalCompositeOperation = 'source-over';
  }
  
  // Hide feedback
  hideScratchFeedback();
}

function showScratchFeedback() {
  // Add visual indicator that scratch erase is active
  const canvas = state.canvas;
  canvas.classList.add('scratch-erasing');
}

function hideScratchFeedback() {
  const canvas = state.canvas;
  canvas.classList.remove('scratch-erasing');
}

function getPaperBackgroundColor() {
  const paperColor = state.currentNotebook?.paperSettings?.paperColor || 'light';
  const colorMap = {
    'light': '#ffffff',
    'cream': '#FDF8E8',
    'dark': '#2C2C2E',
    'black': '#1C1C1E'
  };
  return colorMap[paperColor] || '#ffffff';
}

function clearCanvas(addToHistory = true) {
  // Clear to transparent so CSS paper background shows through
  // Use logical coordinates (context is already scaled)
  state.ctx.save();
  state.ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform for clear
  state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
  state.ctx.restore();
  
  // Ensure scale is applied after clear
  applyCanvasScale();
  
  // Clear text items
  const textLayer = document.getElementById('textLayer');
  if (textLayer) textLayer.innerHTML = '';
  state.textItems = [];
  
  // Only update page data if we have pages loaded
  if (state.pages && state.pages[state.currentPage]) {
    state.pages[state.currentPage].textItems = [];
  }
  
  if (addToHistory) {
    saveHistory();
  }
}

// ========================================
// Touch Handling
// ========================================

function handleTouchStart(e) {
  e.preventDefault();
  
  // Check for pinch gesture (two fingers)
  if (e.touches.length === 2) {
    const center = getTouchCenter(e.touches);
    const pos = getCanvasPositionFromClient(center.x, center.y);
    
    // Check if pinching on a lasso selection - resize instead of zoom
    if (state.currentTool === 'lasso' && state.lassoSelection && isPointInPath(pos, state.lassoSelection.path)) {
      state.selectionPinchStart = {
        distance: getTouchDistance(e.touches),
        bounds: { ...state.lassoSelection.bounds },
        path: state.lassoSelection.path.map(p => ({ ...p })),
        center: pos
      };
      
      // Stop any ongoing drawing
      if (state.isDrawing) {
        stopDrawing();
      }
      return;
    }
    
    // Otherwise, pinch-to-zoom
    state.isPinching = true;
    state.pinchStartDistance = getTouchDistance(e.touches);
    state.pinchStartZoom = state.zoom;
    state.lastPinchCenter = getTouchCenter(e.touches);
    
    // Stop any ongoing drawing
    if (state.isDrawing) {
      stopDrawing();
    }
    return;
  }
  
  // Single touch - normal drawing (only if not currently pinching)
  if (e.touches.length === 1 && !state.isPinching && !state.selectionPinchStart) {
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousedown', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    startDrawing(mouseEvent);
  }
}

function handleTouchMove(e) {
  e.preventDefault();
  
  // Handle pinch-to-resize lasso selection
  if (e.touches.length === 2 && state.selectionPinchStart && state.lassoSelection) {
    const currentDistance = getTouchDistance(e.touches);
    const scale = currentDistance / state.selectionPinchStart.distance;
    
    // Apply scale to selection
    pinchResizeLassoSelection(scale);
    return;
  }
  
  // Handle pinch-to-zoom
  if (e.touches.length === 2 && state.isPinching) {
    const currentDistance = getTouchDistance(e.touches);
    const center = getTouchCenter(e.touches);
    
    // Calculate new zoom based on pinch distance change
    const scale = currentDistance / state.pinchStartDistance;
    const newZoom = Math.min(Math.max(state.pinchStartZoom * scale, state.minZoom), state.maxZoom);
    
    // Get focal point relative to page paper
    const pagePaper = document.getElementById('pagePaper');
    const rect = pagePaper.getBoundingClientRect();
    const focalX = center.x - rect.left;
    const focalY = center.y - rect.top;
    
    setZoom(newZoom, focalX, focalY);
    
    state.lastPinchCenter = center;
    return;
  }
  
  // Single touch - normal drawing (only if not pinching)
  if (e.touches.length === 1 && !state.isPinching && !state.selectionPinchStart) {
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousemove', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    draw(mouseEvent);
  }
}

function handleTouchEnd(e) {
  // If we were pinch-resizing selection
  if (state.selectionPinchStart) {
    state.selectionPinchStart = null;
    saveHistory();
    return;
  }
  
  // If we were pinching, just end the pinch
  if (state.isPinching) {
    state.isPinching = false;
    return;
  }
  stopDrawing();
}

function pinchResizeLassoSelection(scale) {
  if (!state.lassoSelection || !state.selectionPinchStart) return;
  
  const origBounds = state.selectionPinchStart.bounds;
  const origPath = state.selectionPinchStart.path;
  const center = state.selectionPinchStart.center;
  
  // Clamp scale
  scale = Math.max(0.2, Math.min(scale, 5));
  
  // Erase old position
  eraseSelectionArea(state.lassoSelection);
  
  // Calculate new bounds centered on pinch center
  const newWidth = origBounds.width * scale;
  const newHeight = origBounds.height * scale;
  
  // Keep centered on the original center point
  const origCenterX = origBounds.x + origBounds.width / 2;
  const origCenterY = origBounds.y + origBounds.height / 2;
  
  const newX = origCenterX - newWidth / 2;
  const newY = origCenterY - newHeight / 2;
  
  // Update bounds
  state.lassoSelection.bounds = {
    x: newX,
    y: newY,
    width: newWidth,
    height: newHeight
  };
  
  // Scale path points from center
  state.lassoSelection.path = origPath.map(p => ({
    x: origCenterX + (p.x - origCenterX) * scale,
    y: origCenterY + (p.y - origCenterY) * scale
  }));
  
  // Update visual and draw content
  updateLassoSelectionVisual();
  drawSelectionContent(state.lassoSelection);
  
  // Update UI elements
  showLassoActions(state.lassoSelection.bounds);
  updateLassoResizeHandles();
}

// ========================================
// Zoom Functions
// ========================================

function handleWheelZoom(e) {
  // Check for pinch gesture on trackpad (ctrlKey is true for trackpad pinch)
  // or Ctrl/Cmd + scroll for mouse wheel zoom
  if (e.ctrlKey || e.metaKey) {
    // Prevent browser's native zoom
    e.preventDefault();
    e.stopPropagation();
    
    const pagePaper = document.getElementById('pagePaper');
    const rect = pagePaper.getBoundingClientRect();
    
    // Get mouse position relative to page paper (accounting for current zoom)
    const mouseX = (e.clientX - rect.left) / state.zoom;
    const mouseY = (e.clientY - rect.top) / state.zoom;
    
    // Calculate new zoom level
    // For trackpad pinch, deltaY is typically smaller, so adjust sensitivity
    const delta = -e.deltaY * 0.01;
    const newZoom = Math.min(Math.max(state.zoom + delta, state.minZoom), state.maxZoom);
    
    if (newZoom !== state.zoom) {
      setZoom(newZoom, mouseX, mouseY);
    }
  }
}

function setZoom(newZoom, focalX = null, focalY = null) {
  const container = document.getElementById('canvasContainer');
  const pagePaper = document.getElementById('pagePaper');
  
  const oldZoom = state.zoom;
  state.zoom = newZoom;
  
  // Apply zoom transform
  pagePaper.style.transform = `scale(${state.zoom})`;
  pagePaper.style.transformOrigin = 'center top';
  
  // Adjust scroll position to keep the focal point centered
  if (focalX !== null && focalY !== null && oldZoom !== newZoom) {
    const containerRect = container.getBoundingClientRect();
    const scrollLeft = container.scrollLeft;
    const scrollTop = container.scrollTop;
    
    // Calculate the position of the focal point relative to the container viewport
    const viewportX = focalX * oldZoom - scrollLeft;
    const viewportY = focalY * oldZoom - scrollTop;
    
    // Calculate new scroll position to keep focal point at the same viewport position
    const newScrollLeft = focalX * newZoom - viewportX;
    const newScrollTop = focalY * newZoom - viewportY;
    
    container.scrollLeft = Math.max(0, newScrollLeft);
    container.scrollTop = Math.max(0, newScrollTop);
  }
  
  // Update zoom indicator
  updateZoomIndicator();
}

function zoomIn() {
  const newZoom = Math.min(state.zoom + state.zoomStep, state.maxZoom);
  setZoom(newZoom);
}

function zoomOut() {
  const newZoom = Math.max(state.zoom - state.zoomStep, state.minZoom);
  setZoom(newZoom);
}

function resetZoom() {
  setZoom(1);
}

function updateZoomIndicator() {
  const indicator = document.getElementById('zoomIndicator');
  if (indicator) {
    indicator.textContent = Math.round(state.zoom * 100) + '%';
    
    // Show/hide reset button based on zoom level
    const resetBtn = document.getElementById('zoomReset');
    if (resetBtn) {
      resetBtn.style.opacity = state.zoom === 1 ? '0.5' : '1';
    }
  }
}

// Handle pinch-to-zoom for touch devices
function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function getTouchCenter(touches) {
  return {
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2
  };
}

// ========================================
// Position Helpers
// ========================================

function getCanvasPosition(e) {
  const rect = state.canvas.getBoundingClientRect();
  
  // Get position relative to canvas element (CSS/logical coordinates)
  // Account for zoom level - the canvas is scaled, so we need to convert
  // screen coordinates to canvas coordinates
  const x = (e.clientX - rect.left) / state.zoom;
  const y = (e.clientY - rect.top) / state.zoom;
  
  return { x, y };
}

function getCanvasPositionFromClient(clientX, clientY) {
  const rect = state.canvas.getBoundingClientRect();
  const x = (clientX - rect.left) / state.zoom;
  const y = (clientY - rect.top) / state.zoom;
  return { x, y };
}

// ========================================
// History (Undo/Redo)
// ========================================

function saveHistory() {
  // Remove any redo states
  state.history = state.history.slice(0, state.historyIndex + 1);
  
  // Save current state
  const imageData = state.canvas.toDataURL();
  state.history.push({
    imageData,
    textItems: JSON.parse(JSON.stringify(state.textItems))
  });
  
  // Limit history size
  if (state.history.length > state.maxHistory) {
    state.history.shift();
  } else {
    state.historyIndex++;
  }
  
  // Save page data if we have pages loaded
  if (state.pages && state.pages[state.currentPage]) {
    state.pages[state.currentPage].data = imageData;
    state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
  }
}

function undo() {
  if (state.historyIndex > 0) {
    state.historyIndex--;
    restoreHistory();
  }
}

function redo() {
  if (state.historyIndex < state.history.length - 1) {
    state.historyIndex++;
    restoreHistory();
  }
}

function restoreHistory() {
  const historyState = state.history[state.historyIndex];
  
  const img = new Image();
  img.onload = () => {
    // Clear canvas properly
    state.ctx.save();
    state.ctx.setTransform(1, 0, 0, 1, 0, 0);
    state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
    state.ctx.restore();
    applyCanvasScale();
    
    // Draw image at logical size (context is already scaled)
    state.ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
  };
  img.src = historyState.imageData;
  
  // Restore text items
  state.textItems = JSON.parse(JSON.stringify(historyState.textItems));
  renderTextItems();
}

// ========================================
// Text Tool
// ========================================

function handleTextClick(e) {
  const pos = getCanvasPosition(e);
  state.textPosition = pos;
  showTextModal();
}

function showTextModal() {
  const modal = document.getElementById('textModal');
  const input = document.getElementById('textInput');
  modal.classList.add('visible');
  input.value = '';
  input.focus();
}

function hideTextModal() {
  const modal = document.getElementById('textModal');
  modal.classList.remove('visible');
}

function addTextItem(text) {
  if (!text.trim()) return;
  
  const id = 'text-' + Date.now();
  const textItem = {
    id,
    text,
    x: state.textPosition.x,
    y: state.textPosition.y,
    color: state.currentColor,
    fontSize: 18
  };
  
  state.textItems.push(textItem);
  renderTextItem(textItem);
  saveHistory();
}

function renderTextItems() {
  const textLayer = document.getElementById('textLayer');
  textLayer.innerHTML = '';
  state.textItems.forEach(item => renderTextItem(item));
}

function renderTextItem(item) {
  const textLayer = document.getElementById('textLayer');
  const el = document.createElement('div');
  el.className = 'text-item';
  el.id = item.id;
  el.textContent = item.text;
  el.style.left = item.x + 'px';
  el.style.top = item.y + 'px';
  el.style.color = item.color;
  el.style.fontSize = item.fontSize + 'px';
  
  // Make draggable
  el.addEventListener('mousedown', (e) => {
    if (state.currentTool === 'select') {
      startDragText(e, item);
    }
  });
  
  textLayer.appendChild(el);
}

function startDragText(e, item) {
  e.stopPropagation();
  state.selectedTextItem = item;
  
  const el = document.getElementById(item.id);
  el.classList.add('selected');
  
  const startX = e.clientX;
  const startY = e.clientY;
  const origX = item.x;
  const origY = item.y;
  
  function onMouseMove(e) {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    item.x = origX + dx;
    item.y = origY + dy;
    el.style.left = item.x + 'px';
    el.style.top = item.y + 'px';
  }
  
  function onMouseUp() {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    el.classList.remove('selected');
    state.selectedTextItem = null;
    saveHistory();
  }
  
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
}

function handleSelectClick(e) {
  // Deselect any selected text
  document.querySelectorAll('.text-item.selected').forEach(el => {
    el.classList.remove('selected');
  });
}

// ========================================
// Toolbar
// ========================================

function initToolbar() {
  // Tool buttons
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.addEventListener('click', () => {
      setTool(btn.dataset.tool);
    });
  });
  
  // Color buttons
  document.querySelectorAll('.color-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setColor(btn.dataset.color);
    });
  });
  
  // Size buttons
  document.querySelectorAll('.size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setSize(parseInt(btn.dataset.size));
    });
  });
  
  // Action buttons
  document.getElementById('undoBtn').addEventListener('click', undo);
  document.getElementById('redoBtn').addEventListener('click', redo);
  document.getElementById('clearBtn').addEventListener('click', () => {
    if (confirm('Clear this page? This cannot be undone.')) {
      clearCanvas();
    }
  });
  
  // Text modal
  document.getElementById('confirmText').addEventListener('click', () => {
    const text = document.getElementById('textInput').value;
    addTextItem(text);
    hideTextModal();
  });
  
  document.getElementById('cancelText').addEventListener('click', hideTextModal);
  
  document.getElementById('textInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      document.getElementById('confirmText').click();
    }
    if (e.key === 'Escape') {
      hideTextModal();
    }
  });
  
}

function setTool(tool) {
  state.currentTool = tool;
  
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  
  // Hide AI popup when changing tools
  if (tool !== 'ai-select') {
    hideAIPopup();
  }
  
  // Clear lasso selection when changing tools
  if (tool !== 'lasso' && typeof clearLassoSelection === 'function') {
    clearLassoSelection();
  }
  
  // Update cursor
  if (tool === 'text') {
    state.canvas.style.cursor = 'text';
  } else if (tool === 'lasso') {
    state.canvas.style.cursor = 'crosshair';
  } else if (tool === 'ai-select') {
    state.canvas.style.cursor = 'crosshair';
  } else if (tool === 'eraser') {
    state.canvas.style.cursor = 'crosshair';
  } else {
    state.canvas.style.cursor = 'crosshair';
  }
}

function setColor(color) {
  state.currentColor = color;
  
  // Update current color button in toolbar
  const currentColorBtn = document.getElementById('currentColorBtn');
  if (currentColorBtn) {
    currentColorBtn.dataset.color = color;
    currentColorBtn.style.setProperty('--btn-color', color);
    currentColorBtn.title = `Current: ${color}`;
  }
  
  // Update toolbar color buttons - only current-color btn should be active
  document.querySelectorAll('.color-btn').forEach(btn => {
    btn.classList.toggle('active', btn.classList.contains('current-color'));
  });
  
  // Update color picker grid items
  document.querySelectorAll('.color-grid-item').forEach(item => {
    item.classList.toggle('active', item.dataset.color === color);
  });
  
  // Update custom color inputs
  const customInput = document.getElementById('customColorInput');
  const hexInput = document.getElementById('customColorHex');
  if (customInput) customInput.value = color;
  if (hexInput) hexInput.value = color;
}

// ========================================
// COLOR PICKER FUNCTIONALITY
// ========================================

const colorPalettes = {
  basic: ['#1d1d1f', '#ffffff', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e', '#8e8e93', '#636366', '#48484a'],
  pastel: ['#ffb3ba', '#ffdfba', '#ffffba', '#baffc9', '#bae1ff', '#e0bbff', '#ffc8dd', '#bde0fe', '#a2d2ff', '#cdb4db', '#ffc6ff', '#caffbf', '#fdffb6', '#9bf6ff'],
  neon: ['#ff0080', '#ff00ff', '#8000ff', '#0080ff', '#00ffff', '#00ff80', '#00ff00', '#80ff00', '#ffff00', '#ff8000', '#ff0000', '#ff0040', '#ff00bf', '#bf00ff'],
  earth: ['#8b4513', '#a0522d', '#cd853f', '#deb887', '#d2691e', '#bc8f8f', '#f4a460', '#c4a484', '#8b7355', '#6b4423', '#3d2914', '#5c4033', '#704214', '#8b6914'],
  ocean: ['#001f3f', '#003366', '#004080', '#0059b3', '#0073e6', '#1a8cff', '#4da6ff', '#80bfff', '#99ccff', '#b3d9ff', '#cce6ff', '#00b4d8', '#0077b6', '#023e8a'],
  sunset: ['#ff6b6b', '#ee5a5a', '#ff8787', '#ffa07a', '#ffb347', '#ffc857', '#ffe066', '#ff9e80', '#ff7043', '#ff5722', '#e64a19', '#bf360c', '#870000', '#ff1744']
};

let savedColors = [];

function initColorPicker() {
  const pickerBtn = document.getElementById('colorPickerBtn');
  const popup = document.getElementById('colorPickerPopup');
  const closeBtn = document.getElementById('colorPickerClose');
  const customColorInput = document.getElementById('customColorInput');
  const hexInput = document.getElementById('customColorHex');
  const addColorBtn = document.getElementById('addCustomColor');
  const paletteSelect = document.getElementById('paletteSelect');
  
  if (!pickerBtn || !popup) return;
  
  // Load saved colors from localStorage
  loadSavedColors();
  
  // Toggle popup
  pickerBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    popup.classList.toggle('visible');
    if (popup.classList.contains('visible')) {
      renderPaletteColors(paletteSelect.value);
      renderSavedColors();
    }
  });
  
  // Close popup
  closeBtn.addEventListener('click', () => {
    popup.classList.remove('visible');
  });
  
  // Close on outside click
  document.addEventListener('click', (e) => {
    if (!popup.contains(e.target) && e.target !== pickerBtn) {
      popup.classList.remove('visible');
    }
  });
  
  // Sync color input and hex input
  customColorInput.addEventListener('input', () => {
    hexInput.value = customColorInput.value;
    setColor(customColorInput.value);
  });
  
  hexInput.addEventListener('input', () => {
    let hex = hexInput.value;
    if (!hex.startsWith('#')) hex = '#' + hex;
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
      customColorInput.value = hex;
      setColor(hex);
    }
  });
  
  hexInput.addEventListener('blur', () => {
    let hex = hexInput.value;
    if (!hex.startsWith('#')) hex = '#' + hex;
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
      hexInput.value = customColorInput.value;
    }
  });
  
  // Add custom color to saved
  addColorBtn.addEventListener('click', () => {
    const color = customColorInput.value;
    if (!savedColors.includes(color)) {
      savedColors.unshift(color);
      if (savedColors.length > 16) savedColors.pop();
      saveSavedColors();
      renderSavedColors();
      showToast('Color saved!');
    }
  });
  
  // Palette change
  paletteSelect.addEventListener('change', () => {
    renderPaletteColors(paletteSelect.value);
  });
  
  // Initial render
  renderPaletteColors('basic');
  renderSavedColors();
}

function renderPaletteColors(paletteName) {
  const container = document.getElementById('paletteColors');
  if (!container) return;
  
  const colors = colorPalettes[paletteName] || colorPalettes.basic;
  
  container.innerHTML = colors.map(color => `
    <button class="color-grid-item ${state.currentColor === color ? 'active' : ''}" 
            data-color="${color}" 
            style="background: ${color}; ${color === '#ffffff' ? 'border: 1px solid var(--border-light);' : ''}"
            title="${color}">
    </button>
  `).join('');
  
  // Add click handlers
  container.querySelectorAll('.color-grid-item').forEach(item => {
    item.addEventListener('click', () => {
      setColor(item.dataset.color);
    });
  });
}

function renderSavedColors() {
  const container = document.getElementById('savedColors');
  if (!container) return;
  
  if (savedColors.length === 0) {
    container.innerHTML = '';
    return;
  }
  
  container.innerHTML = savedColors.map(color => `
    <button class="color-grid-item saved ${state.currentColor === color ? 'active' : ''}" 
            data-color="${color}" 
            style="background: ${color}; ${color === '#ffffff' ? 'border: 1px solid var(--border-light);' : ''}"
            title="${color}">
      <span class="delete-color" data-color="${color}">×</span>
    </button>
  `).join('');
  
  // Add click handlers
  container.querySelectorAll('.color-grid-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.classList.contains('delete-color')) {
        const colorToDelete = e.target.dataset.color;
        savedColors = savedColors.filter(c => c !== colorToDelete);
        saveSavedColors();
        renderSavedColors();
      } else {
        setColor(item.dataset.color);
      }
    });
  });
}

function loadSavedColors() {
  try {
    const saved = localStorage.getItem('autonote_saved_colors');
    if (saved) {
      savedColors = JSON.parse(saved);
    }
  } catch (e) {
    console.warn('Could not load saved colors:', e);
  }
}

function saveSavedColors() {
  try {
    localStorage.setItem('autonote_saved_colors', JSON.stringify(savedColors));
  } catch (e) {
    console.warn('Could not save colors:', e);
  }
}

function setSize(size) {
  state.currentSize = size;
  
  document.querySelectorAll('.size-btn').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.size) === size);
  });
}

async function exportPage() {
  const link = document.createElement('a');
  link.download = `autonote-page-${state.currentPage + 1}.png`;
  link.href = await getMergedCanvasData();
  link.click();
}

// ========================================
// Keyboard Shortcuts
// ========================================

function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Check if we're in the editor view
    const editorView = document.getElementById('editorView');
    const isInEditor = editorView && !editorView.classList.contains('hidden');
    
    // Skip if typing in input (except for undo/redo which should always work)
    const isTyping = e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.isContentEditable;
    
    // Ctrl/Cmd + Z = Undo (works even in inputs for canvas undo)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (isInEditor && !isTyping) {
        e.preventDefault();
        e.stopPropagation();
        undo();
        return;
      }
    }
    
    // Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z = Redo
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      if (isInEditor && !isTyping) {
        e.preventDefault();
        e.stopPropagation();
        redo();
        return;
      }
    }
    
    // Skip other shortcuts if typing
    if (isTyping) return;
    
    // Zoom shortcuts
    // Ctrl/Cmd + Plus/Equal = Zoom In
    if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      zoomIn();
    }
    
    // Ctrl/Cmd + Minus = Zoom Out
    if ((e.ctrlKey || e.metaKey) && e.key === '-') {
      e.preventDefault();
      zoomOut();
    }
    
    // Ctrl/Cmd + 0 = Reset Zoom
    if ((e.ctrlKey || e.metaKey) && e.key === '0') {
      e.preventDefault();
      resetZoom();
    }
    
    // Ctrl/Cmd + W = Close current tab
    if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
      e.preventDefault();
      if (state.activeTabId && state.currentView === 'editor') {
        closeTab(state.activeTabId);
      }
    }
    
    // Tool shortcuts
    if (e.key === 'p') setTool('pen');
    if (e.key === 'b' && !e.ctrlKey && !e.metaKey) setTool('ballpoint');
    if (e.key === 'h') setTool('highlighter');
    if (e.key === 'e') setTool('eraser');
    if (e.key === 't') setTool('text');
    if (e.key === 'l' && !e.ctrlKey && !e.metaKey) setTool('lasso');
    if (e.key === 'a' && !e.ctrlKey && !e.metaKey) setTool('ai-select');
    
    // Escape to cancel AI selection, lasso, or close AI chat
    if (e.key === 'Escape') {
      hideAIPopup();
      if (typeof closeAIChat === 'function') {
        closeAIChat();
      }
      if (typeof clearLassoSelection === 'function') {
        clearLassoSelection();
      }
    }
  });
}

// ========================================
// Page Management
// ========================================

function initPageManagement() {
  document.getElementById('addPage').addEventListener('click', addNewPage);
  document.getElementById('prevPage').addEventListener('click', goToPrevPage);
  document.getElementById('nextPage').addEventListener('click', goToNextPage);
  
  // Zoom controls
  document.getElementById('zoomIn').addEventListener('click', zoomIn);
  document.getElementById('zoomOut').addEventListener('click', zoomOut);
  document.getElementById('zoomReset').addEventListener('click', resetZoom);
  
  updatePageList();
  updatePageNav();
  updateZoomIndicator();
}

function addNewPage() {
  const pageNum = state.pages.length + 1;
  const newPage = {
    id: 'page' + Date.now(),
    name: `Page ${pageNum}`,
    data: null,
    textItems: []
  };
  
  state.pages.push(newPage);
  state.currentPage = state.pages.length - 1;
  
  // Clear canvas for new page
  clearCanvas(false);
  state.history = [];
  state.historyIndex = -1;
  saveHistory();
  
  updatePageList();
  updatePageNav();
}

function goToPage(index) {
  if (index < 0 || index >= state.pages.length) return;
  
  // Save current page (flatten graphs and images first)
  state.graphObjects.forEach(graph => drawGraphObject(graph, false));
  state.imageObjects.forEach(img => drawImageObject(img, false));
  state.pages[state.currentPage].data = state.canvas.toDataURL();
  state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
  state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
  state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  
  // Clear graph and image selection
  state.selectedGraph = null;
  state.selectedImage = null;
  
  state.currentPage = index;
  
  // Load page
  const page = state.pages[index];
  
  // Load graph and image objects
  state.graphObjects = page.graphObjects ? JSON.parse(JSON.stringify(page.graphObjects)) : [];
  state.imageObjects = page.imageObjects ? JSON.parse(JSON.stringify(page.imageObjects)) : [];
  
  if (page.data) {
    const img = new Image();
    img.onload = () => {
      // Clear canvas properly
      state.ctx.save();
      state.ctx.setTransform(1, 0, 0, 1, 0, 0);
      state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
      state.ctx.restore();
      applyCanvasScale();
      
      // Draw at logical size (context is already scaled)
      state.ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
      
      // Draw graph and image objects
      drawAllGraphObjects();
      drawAllImageObjects();
    };
    img.src = page.data;
  } else {
    clearCanvas(false);
    drawAllGraphObjects();
    drawAllImageObjects();
  }
  
  // Load text items
  state.textItems = JSON.parse(JSON.stringify(page.textItems || []));
  renderTextItems();
  
  // Reset history for this page
  state.history = [];
  state.historyIndex = -1;
  saveHistory();
  
  updatePageList();
  updatePageNav();
}

function goToPrevPage() {
  if (state.currentPage > 0) {
    goToPage(state.currentPage - 1);
  }
}

function goToNextPage() {
  if (state.currentPage < state.pages.length - 1) {
    goToPage(state.currentPage + 1);
  }
}

function updatePageList() {
  const list = document.getElementById('pageList');
  list.innerHTML = '';
  
  state.pages.forEach((page, index) => {
    const li = document.createElement('li');
    li.className = 'page-item' + (index === state.currentPage ? ' active' : '');
    li.dataset.id = page.id;
    li.dataset.index = index;
    li.draggable = true;
    li.innerHTML = `
      <span class="drag-handle" title="Drag to reorder">⋮⋮</span>
      <span class="page-icon">📄</span>
      <span class="page-name">${page.name}</span>
      <button class="page-delete" title="Delete page" data-index="${index}">×</button>
    `;
    
    // Click to navigate (but not on delete button or drag handle)
    li.addEventListener('click', (e) => {
      if (!e.target.classList.contains('page-delete') && !e.target.classList.contains('drag-handle')) {
        goToPage(index);
      }
    });
    
    // Delete button
    li.querySelector('.page-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      deletePage(index);
    });
    
    // Drag events
    li.addEventListener('dragstart', handleDragStart);
    li.addEventListener('dragover', handleDragOver);
    li.addEventListener('dragenter', handleDragEnter);
    li.addEventListener('dragleave', handleDragLeave);
    li.addEventListener('drop', handleDrop);
    li.addEventListener('dragend', handleDragEnd);
    
    list.appendChild(li);
  });
}

// Page drag and drop
let draggedPageIndex = null;

function handleDragStart(e) {
  draggedPageIndex = parseInt(e.target.dataset.index);
  e.target.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function handleDragEnter(e) {
  e.preventDefault();
  const li = e.target.closest('.page-item');
  if (li && parseInt(li.dataset.index) !== draggedPageIndex) {
    li.classList.add('drag-over');
  }
}

function handleDragLeave(e) {
  const li = e.target.closest('.page-item');
  if (li) {
    li.classList.remove('drag-over');
  }
}

function handleDrop(e) {
  e.preventDefault();
  const li = e.target.closest('.page-item');
  if (li) {
    li.classList.remove('drag-over');
    const targetIndex = parseInt(li.dataset.index);
    if (draggedPageIndex !== null && draggedPageIndex !== targetIndex) {
      reorderPages(draggedPageIndex, targetIndex);
    }
  }
}

function handleDragEnd(e) {
  e.target.classList.remove('dragging');
  document.querySelectorAll('.page-item').forEach(item => {
    item.classList.remove('drag-over');
  });
  draggedPageIndex = null;
}

async function reorderPages(fromIndex, toIndex) {
  // Save current page data first
  state.pages[state.currentPage].data = await getMergedCanvasData();
  state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
  state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
  state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  
  // Reorder the array
  const [movedPage] = state.pages.splice(fromIndex, 1);
  state.pages.splice(toIndex, 0, movedPage);
  
  // Update current page index if needed
  if (state.currentPage === fromIndex) {
    state.currentPage = toIndex;
  } else if (fromIndex < state.currentPage && toIndex >= state.currentPage) {
    state.currentPage--;
  } else if (fromIndex > state.currentPage && toIndex <= state.currentPage) {
    state.currentPage++;
  }
  
  updatePageList();
  updatePageNav();
  await saveToStorage();
}

function deletePage(index) {
  // Don't delete if it's the last page
  if (state.pages.length <= 1) {
    alert('Cannot delete the last page');
    return;
  }
  
  // Confirm deletion
  if (!confirm(`Delete "${state.pages[index].name}"?`)) {
    return;
  }
  
  // Save current page data before deletion (if not deleting current page)
  if (index !== state.currentPage) {
    state.pages[state.currentPage].data = state.canvas.toDataURL();
    state.pages[state.currentPage].textItems = JSON.parse(JSON.stringify(state.textItems));
    state.pages[state.currentPage].graphObjects = JSON.parse(JSON.stringify(state.graphObjects));
    state.pages[state.currentPage].imageObjects = JSON.parse(JSON.stringify(state.imageObjects));
  }
  
  // Remove the page
  state.pages.splice(index, 1);
  
  // Adjust current page index
  let newCurrentPage = state.currentPage;
  if (index < state.currentPage) {
    // Deleted a page before current, shift index down
    newCurrentPage = state.currentPage - 1;
  } else if (index === state.currentPage) {
    // Deleted current page, go to previous or stay at 0
    newCurrentPage = Math.min(state.currentPage, state.pages.length - 1);
  }
  
  // Update state without triggering save
  state.currentPage = newCurrentPage;
  
  // Load the new current page content
  const page = state.pages[state.currentPage];
  if (page.data) {
    const img = new Image();
    img.onload = () => {
      // Clear canvas properly
      state.ctx.save();
      state.ctx.setTransform(1, 0, 0, 1, 0, 0);
      state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
      state.ctx.restore();
      applyCanvasScale();
      
      // Draw at logical size (context is already scaled)
      state.ctx.drawImage(img, 0, 0, state.canvasWidth, state.canvasHeight);
    };
    img.src = page.data;
  } else {
    clearCanvas(false);
  }
  
  // Restore text items
  state.textItems = page.textItems ? JSON.parse(JSON.stringify(page.textItems)) : [];
  renderTextItems();
  
  updatePageList();
  updatePageNav();
  saveToStorage();
}

function updatePageNav() {
  document.getElementById('currentPageNum').textContent = state.currentPage + 1;
  document.getElementById('totalPages').textContent = state.pages.length;
  document.getElementById('prevPage').disabled = state.currentPage === 0;
  document.getElementById('nextPage').disabled = state.currentPage === state.pages.length - 1;
}

// ========================================
// AI Selection Tool
// ========================================

function initAISelection() {
  const popup = document.getElementById('aiPopup');
  const popupInput = document.getElementById('aiPopupInput');
  const popupSend = document.getElementById('aiPopupSend');
  
  // Action buttons in popup
  document.querySelectorAll('.ai-popup-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      handleAIAction(btn.dataset.action);
    });
  });
  
  // Custom input in popup
  popupSend.addEventListener('click', () => {
    const query = popupInput.value.trim();
    if (query) {
      handleAIAction('custom', query);
      popupInput.value = '';
    }
  });
  
  popupInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      popupSend.click();
    }
    if (e.key === 'Escape') {
      hideAIPopup();
    }
  });
  
  // Close popup when clicking outside
  document.addEventListener('click', (e) => {
    if (!popup.contains(e.target) && 
        !e.target.closest('.ai-selection-box') &&
        state.currentTool !== 'ai-select') {
      hideAIPopup();
    }
  });
}

// ========================================
// Lasso Selection Functions
// ========================================

function startLasso(e) {
  const pos = getCanvasPosition(e);
  
  // Check if clicking on resize handle first
  if (state.lassoSelection) {
    const handle = getLassoResizeHandle(pos, state.lassoSelection.bounds);
    if (handle) {
      state.isResizingSelection = true;
      state.resizeHandle = handle;
      state.resizeStartPos = { x: pos.x, y: pos.y };
      // Store original state for scaling
      state.lassoSelection.originalBounds = { ...state.lassoSelection.bounds };
      state.lassoSelection.originalPath = state.lassoSelection.path.map(p => ({ ...p }));
      return;
    }
    
    // Check if clicking inside selection to move it
    if (isPointInPath(pos, state.lassoSelection.path)) {
      state.isMovingSelection = true;
      state.selectionOffset = {
        x: pos.x - state.lassoSelection.bounds.x,
        y: pos.y - state.lassoSelection.bounds.y
      };
      return;
    }
  }
  
  // Clear any existing selection
  clearLassoSelection();
  
  state.isLassoing = true;
  state.lassoPoints = [pos];
  
  updateLassoPath();
}

function getLassoResizeHandle(pos, bounds) {
  const handleSize = 20; // Hit area for handles
  const corners = {
    nw: { x: bounds.x, y: bounds.y },
    ne: { x: bounds.x + bounds.width, y: bounds.y },
    sw: { x: bounds.x, y: bounds.y + bounds.height },
    se: { x: bounds.x + bounds.width, y: bounds.y + bounds.height }
  };
  
  for (const [handle, corner] of Object.entries(corners)) {
    const dx = pos.x - corner.x;
    const dy = pos.y - corner.y;
    if (Math.sqrt(dx * dx + dy * dy) < handleSize) {
      return handle;
    }
  }
  return null;
}

function updateLasso(e) {
  if (state.isResizingSelection && state.lassoSelection) {
    resizeLassoSelection(e);
    return;
  }
  
  if (state.isMovingSelection && state.lassoSelection) {
    moveLassoSelection(e);
    return;
  }
  
  if (!state.isLassoing) return;
  
  const pos = getCanvasPosition(e);
  state.lassoPoints.push(pos);
  
  updateLassoPath();
}

function finishLasso(e) {
  if (state.isResizingSelection) {
    state.isResizingSelection = false;
    state.resizeHandle = null;
    state.resizeStartPos = null;
    saveHistory();
    return;
  }
  
  if (state.isMovingSelection) {
    state.isMovingSelection = false;
    saveHistory();
    return;
  }
  
  if (!state.isLassoing) return;
  state.isLassoing = false;
  
  // Need at least 3 points for a valid selection
  if (state.lassoPoints.length < 3) {
    clearLassoSelection();
    return;
  }
  
  // Close the path
  state.lassoPoints.push(state.lassoPoints[0]);
  
  // Create selection from lasso
  createLassoSelection();
}

function updateLassoPath() {
  const lassoPath = document.getElementById('lassoPath');
  if (state.lassoPoints.length < 2) {
    lassoPath.setAttribute('d', '');
    return;
  }
  
  let d = `M ${state.lassoPoints[0].x} ${state.lassoPoints[0].y}`;
  for (let i = 1; i < state.lassoPoints.length; i++) {
    d += ` L ${state.lassoPoints[i].x} ${state.lassoPoints[i].y}`;
  }
  
  lassoPath.setAttribute('d', d);
}

function createLassoSelection() {
  const lassoPath = document.getElementById('lassoPath');
  const lassoSelection = document.getElementById('lassoSelection');
  
  // Get path data and close it
  let d = `M ${state.lassoPoints[0].x} ${state.lassoPoints[0].y}`;
  for (let i = 1; i < state.lassoPoints.length; i++) {
    d += ` L ${state.lassoPoints[i].x} ${state.lassoPoints[i].y}`;
  }
  d += ' Z';
  
  // Calculate bounds
  const bounds = getLassoBounds(state.lassoPoints);
  
  // Capture the content within the selection
  const imageData = captureSelectionContent(bounds);
  
  // Store selection
  state.lassoSelection = {
    path: [...state.lassoPoints],
    pathData: d,
    bounds: bounds,
    imageData: imageData
  };
  
  // Clear lasso drawing path and show selection
  lassoPath.setAttribute('d', '');
  lassoSelection.setAttribute('d', d);
  
  // Show action buttons
  showLassoActions(bounds);
}

function getLassoBounds(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  };
}

function isPointInPath(point, path) {
  // Ray casting algorithm
  let inside = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const xi = path[i].x, yi = path[i].y;
    const xj = path[j].x, yj = path[j].y;
    
    if (((yi > point.y) !== (yj > point.y)) &&
        (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function captureSelectionContent(bounds) {
  const pr = state.pixelRatio;
  const srcX = Math.floor(bounds.x * pr);
  const srcY = Math.floor(bounds.y * pr);
  const srcWidth = Math.ceil(bounds.width * pr);
  const srcHeight = Math.ceil(bounds.height * pr);
  
  console.log('Capturing selection content:', { bounds, pr, srcX, srcY, srcWidth, srcHeight });
  console.log('Canvas size:', state.canvas.width, 'x', state.canvas.height);
  
  // Create temp canvas for the selection
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = srcWidth;
  tempCanvas.height = srcHeight;
  const tempCtx = tempCanvas.getContext('2d');
  
  // Copy the bounded region from the main canvas
  tempCtx.drawImage(
    state.canvas,
    srcX, srcY, srcWidth, srcHeight,
    0, 0, srcWidth, srcHeight
  );
  
  // Check if the canvas has any non-transparent pixels
  const imgData = tempCtx.getImageData(0, 0, srcWidth, srcHeight);
  let hasContent = false;
  for (let i = 3; i < imgData.data.length; i += 4) {
    if (imgData.data[i] > 0) {
      hasContent = true;
      break;
    }
  }
  console.log('Selection has visible content:', hasContent);
  
  return tempCanvas;
}

function moveLassoSelection(e) {
  if (!state.lassoSelection) return;
  
  const pos = getCanvasPosition(e);
  const newX = pos.x - state.selectionOffset.x;
  const newY = pos.y - state.selectionOffset.y;
  
  const dx = newX - state.lassoSelection.bounds.x;
  const dy = newY - state.lassoSelection.bounds.y;
  
  // Erase old position (clear the bounded area)
  eraseSelectionArea(state.lassoSelection);
  
  // Update bounds
  state.lassoSelection.bounds.x = newX;
  state.lassoSelection.bounds.y = newY;
  
  // Update path points
  state.lassoSelection.path = state.lassoSelection.path.map(p => ({
    x: p.x + dx,
    y: p.y + dy
  }));
  
  // Update path data and SVG
  updateLassoSelectionVisual();
  
  // Draw at new position
  drawSelectionContent(state.lassoSelection);
  
  // Update action buttons and resize handles position
  showLassoActions(state.lassoSelection.bounds);
  updateLassoResizeHandles();
}

function resizeLassoSelection(e) {
  if (!state.lassoSelection || !state.resizeHandle || !state.resizeStartPos) return;
  
  const pos = getCanvasPosition(e);
  const origBounds = state.lassoSelection.originalBounds;
  const origPath = state.lassoSelection.originalPath;
  
  // Calculate scale factors based on handle position
  let scaleX = 1, scaleY = 1;
  let anchorX = origBounds.x, anchorY = origBounds.y;
  
  const handle = state.resizeHandle;
  
  if (handle === 'se') {
    // Bottom-right: anchor is top-left
    anchorX = origBounds.x;
    anchorY = origBounds.y;
    scaleX = Math.max(0.1, (pos.x - anchorX) / origBounds.width);
    scaleY = Math.max(0.1, (pos.y - anchorY) / origBounds.height);
  } else if (handle === 'sw') {
    // Bottom-left: anchor is top-right
    anchorX = origBounds.x + origBounds.width;
    anchorY = origBounds.y;
    scaleX = Math.max(0.1, (anchorX - pos.x) / origBounds.width);
    scaleY = Math.max(0.1, (pos.y - anchorY) / origBounds.height);
  } else if (handle === 'ne') {
    // Top-right: anchor is bottom-left
    anchorX = origBounds.x;
    anchorY = origBounds.y + origBounds.height;
    scaleX = Math.max(0.1, (pos.x - anchorX) / origBounds.width);
    scaleY = Math.max(0.1, (anchorY - pos.y) / origBounds.height);
  } else if (handle === 'nw') {
    // Top-left: anchor is bottom-right
    anchorX = origBounds.x + origBounds.width;
    anchorY = origBounds.y + origBounds.height;
    scaleX = Math.max(0.1, (anchorX - pos.x) / origBounds.width);
    scaleY = Math.max(0.1, (anchorY - pos.y) / origBounds.height);
  }
  
  // Erase old position
  eraseSelectionArea(state.lassoSelection);
  
  // Calculate new bounds
  const newWidth = origBounds.width * scaleX;
  const newHeight = origBounds.height * scaleY;
  let newX, newY;
  
  if (handle === 'se') {
    newX = anchorX;
    newY = anchorY;
  } else if (handle === 'sw') {
    newX = anchorX - newWidth;
    newY = anchorY;
  } else if (handle === 'ne') {
    newX = anchorX;
    newY = anchorY - newHeight;
  } else if (handle === 'nw') {
    newX = anchorX - newWidth;
    newY = anchorY - newHeight;
  }
  
  // Update bounds
  state.lassoSelection.bounds = {
    x: newX,
    y: newY,
    width: newWidth,
    height: newHeight
  };
  
  // Scale path points from original
  state.lassoSelection.path = origPath.map(p => ({
    x: newX + (p.x - origBounds.x) * scaleX,
    y: newY + (p.y - origBounds.y) * scaleY
  }));
  
  // Update visual and draw content
  updateLassoSelectionVisual();
  drawSelectionContent(state.lassoSelection);
  
  // Update UI elements
  showLassoActions(state.lassoSelection.bounds);
  updateLassoResizeHandles();
}

function updateLassoSelectionVisual() {
  if (!state.lassoSelection) return;
  
  // Update path data
  let d = `M ${state.lassoSelection.path[0].x} ${state.lassoSelection.path[0].y}`;
  for (let i = 1; i < state.lassoSelection.path.length; i++) {
    d += ` L ${state.lassoSelection.path[i].x} ${state.lassoSelection.path[i].y}`;
  }
  d += ' Z';
  state.lassoSelection.pathData = d;
  
  // Update SVG selection path
  document.getElementById('lassoSelection').setAttribute('d', d);
}

function eraseSelectionArea(selection) {
  const pr = state.pixelRatio;
  const bounds = selection.bounds;
  
  // Create clipping path from lasso shape
  state.ctx.save();
  state.ctx.beginPath();
  state.ctx.moveTo(selection.path[0].x, selection.path[0].y);
  for (let i = 1; i < selection.path.length; i++) {
    state.ctx.lineTo(selection.path[i].x, selection.path[i].y);
  }
  state.ctx.closePath();
  state.ctx.clip();
  
  // Clear the clipped area
  state.ctx.clearRect(bounds.x - 5, bounds.y - 5, bounds.width + 10, bounds.height + 10);
  
  state.ctx.restore();
}

function drawSelectionContent(selection) {
  const pr = state.pixelRatio;
  const bounds = selection.bounds;
  
  // Draw the captured image at the new position
  state.ctx.save();
  
  // Create clipping path for the lasso shape
  state.ctx.beginPath();
  state.ctx.moveTo(selection.path[0].x, selection.path[0].y);
  for (let i = 1; i < selection.path.length; i++) {
    state.ctx.lineTo(selection.path[i].x, selection.path[i].y);
  }
  state.ctx.closePath();
  state.ctx.clip();
  
  // Draw the image
  state.ctx.drawImage(
    selection.imageData,
    0, 0, selection.imageData.width, selection.imageData.height,
    bounds.x, bounds.y, bounds.width, bounds.height
  );
  
  state.ctx.restore();
}

function showLassoActions(bounds) {
  const actions = document.getElementById('lassoActions');
  const pagePaper = document.getElementById('pagePaper');
  const paperRect = pagePaper.getBoundingClientRect();
  
  // Position below and centered on selection
  let left = bounds.x + bounds.width / 2 - 60;
  let top = bounds.y + bounds.height + 10;
  
  // Keep within bounds
  left = Math.max(10, Math.min(left, state.canvasWidth - 130));
  top = Math.min(top, state.canvasHeight - 50);
  
  actions.style.left = left + 'px';
  actions.style.top = top + 'px';
  actions.classList.add('visible');
  
  // Show resize handles
  updateLassoResizeHandles();
}

function updateLassoResizeHandles() {
  if (!state.lassoSelection) {
    hideLassoResizeHandles();
    return;
  }
  
  const bounds = state.lassoSelection.bounds;
  let container = document.getElementById('lassoResizeHandles');
  
  // Create handles container if it doesn't exist
  if (!container) {
    container = document.createElement('div');
    container.id = 'lassoResizeHandles';
    container.className = 'lasso-resize-handles';
    container.innerHTML = `
      <div class="lasso-resize-handle nw" data-handle="nw"></div>
      <div class="lasso-resize-handle ne" data-handle="ne"></div>
      <div class="lasso-resize-handle sw" data-handle="sw"></div>
      <div class="lasso-resize-handle se" data-handle="se"></div>
    `;
    document.getElementById('canvasContainer').appendChild(container);
  }
  
  container.style.display = 'block';
  container.style.left = bounds.x + 'px';
  container.style.top = bounds.y + 'px';
  container.style.width = bounds.width + 'px';
  container.style.height = bounds.height + 'px';
}

function hideLassoResizeHandles() {
  const container = document.getElementById('lassoResizeHandles');
  if (container) {
    container.style.display = 'none';
  }
}

function hideLassoActions() {
  document.getElementById('lassoActions').classList.remove('visible');
  hideLassoResizeHandles();
}

function clearLassoSelection() {
  state.lassoPoints = [];
  state.lassoSelection = null;
  state.isLassoing = false;
  state.isMovingSelection = false;
  state.isResizingSelection = false;
  state.resizeHandle = null;
  state.resizeStartPos = null;
  
  document.getElementById('lassoPath').setAttribute('d', '');
  document.getElementById('lassoSelection').setAttribute('d', '');
  hideLassoActions();
  hideLassoResizeHandles();
  if (typeof closeAIChat === 'function') {
    closeAIChat();
  }
}

function deleteLassoSelection() {
  if (!state.lassoSelection) return;
  
  eraseSelectionArea(state.lassoSelection);
  clearLassoSelection();
  saveHistory();
}

function copyLassoSelection() {
  if (!state.lassoSelection) return;
  
  state.clipboardSelection = {
    imageData: state.lassoSelection.imageData,
    bounds: { ...state.lassoSelection.bounds },
    path: state.lassoSelection.path.map(p => ({ ...p }))
  };
}

function cutLassoSelection() {
  if (!state.lassoSelection) return;
  
  copyLassoSelection();
  deleteLassoSelection();
}

function pasteLassoSelection() {
  if (!state.clipboardSelection) return;
  
  // Paste at center of visible area or offset from original
  const newBounds = {
    ...state.clipboardSelection.bounds,
    x: state.clipboardSelection.bounds.x + 20,
    y: state.clipboardSelection.bounds.y + 20
  };
  
  // Draw the pasted content
  const selection = {
    ...state.clipboardSelection,
    bounds: newBounds
  };
  
  drawSelectionContent(selection);
  saveHistory();
}

function initLassoActions() {
  const actions = document.getElementById('lassoActions');
  
  if (!actions) {
    console.warn('Lasso actions element not found');
    return;
  }
  
  actions.addEventListener('click', (e) => {
    console.log('Lasso action clicked:', e.target);
    const btn = e.target.closest('.lasso-action-btn');
    console.log('Found button:', btn);
    if (!btn) return;
    
    const action = btn.dataset.action;
    console.log('Action:', action);
    
    switch (action) {
      case 'delete':
        deleteLassoSelection();
        break;
      case 'copy':
        copyLassoSelection();
        break;
      case 'cut':
        cutLassoSelection();
        break;
      case 'ask-ai':
        openAIChatWithSelection();
        break;
    }
  });
  
  // Clear selection when clicking outside
  document.addEventListener('mousedown', (e) => {
    if (state.currentTool !== 'lasso') return;
    if (!state.lassoSelection) return;
    
    const target = e.target;
    if (target.closest('#lassoActions')) return;
    if (target.closest('#lassoSelection')) return;
    if (target.closest('#aiChatPopup')) return;
    
    // Only check canvas clicks
    if (!target.closest('#drawingCanvas')) return;
    
    const pos = getCanvasPosition(e);
    if (!isPointInPath(pos, state.lassoSelection.path)) {
      clearLassoSelection();
    }
  });
  
  // Keyboard shortcuts for selection
  document.addEventListener('keydown', (e) => {
    if (!state.lassoSelection) return;
    
    // Don't intercept keys when typing in an input or textarea
    const activeEl = document.activeElement;
    const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
    
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (isTyping) return; // Allow normal backspace in inputs
      e.preventDefault();
      // Delete selected image, graph, or lasso selection
      if (state.selectedImage) {
        deleteSelectedImage();
      } else if (state.selectedGraph) {
        deleteSelectedGraph();
      } else {
        deleteLassoSelection();
      }
    }
    
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      if (isTyping) return; // Allow normal copy in inputs
      e.preventDefault();
      copyLassoSelection();
    }
    
    if ((e.ctrlKey || e.metaKey) && e.key === 'x') {
      if (isTyping) return; // Allow normal cut in inputs
      e.preventDefault();
      cutLassoSelection();
    }
    
    if ((e.ctrlKey || e.metaKey) && e.key === 'v' && state.clipboardSelection) {
      if (isTyping) return; // Allow normal paste in inputs
      e.preventDefault();
      pasteLassoSelection();
    }
    
    if (e.key === 'Escape') {
      // Escape should close the AI chat if open, regardless of typing
      const aiPopup = document.getElementById('aiChatPopup');
      if (aiPopup && aiPopup.classList.contains('visible')) {
        closeAIChat();
        return;
      }
      if (!isTyping) {
        clearLassoSelection();
      }
    }
  });
}

// ========================================
// AI Chat Popup Functions
// ========================================

let aiChatImage = null;
let aiChatHistory = [];

function openAIChatWithSelection() {
  console.log('openAIChatWithSelection called');
  console.log('lassoSelection:', state.lassoSelection);
  
  if (!state.lassoSelection) {
    console.log('No lasso selection, returning');
    return;
  }
  
  // Capture the selection as an image
  aiChatImage = captureLassoImage();
  console.log('Captured image:', aiChatImage ? 'yes' : 'no');
  aiChatHistory = [];
  
  // Position the popup near the selection (accounting for zoom)
  const popup = document.getElementById('aiChatPopup');
  const container = document.getElementById('canvasContainer');
  const bounds = state.lassoSelection.bounds;
  
  // Convert canvas coordinates to container coordinates (apply zoom)
  const scaledBounds = {
    x: bounds.x * state.zoom,
    y: bounds.y * state.zoom,
    width: bounds.width * state.zoom,
    height: bounds.height * state.zoom
  };
  
  // Get the page paper position within the container
  const pagePaper = document.getElementById('pagePaper');
  const paperRect = pagePaper.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const paperOffset = {
    x: paperRect.left - containerRect.left + container.scrollLeft,
    y: paperRect.top - containerRect.top + container.scrollTop
  };
  
  // Position to the right of the selection, or left if no space
  let left = paperOffset.x + scaledBounds.x + scaledBounds.width + 20;
  let top = paperOffset.y + scaledBounds.y;
  
  // Keep within container bounds
  const containerWidth = container.clientWidth;
  const containerHeight = container.clientHeight;
  
  if (left + 360 > containerWidth) {
    left = paperOffset.x + scaledBounds.x - 370;
  }
  if (left < 10) left = 10;
  if (top + 450 > containerHeight + container.scrollTop) {
    top = containerHeight + container.scrollTop - 460;
  }
  if (top < container.scrollTop + 10) top = container.scrollTop + 10;
  
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
  
  // Show the popup
  popup.classList.add('visible');
  console.log('Popup should be visible now');
  console.log('Popup position:', left, top);
  
  // Show context indicator
  document.getElementById('aiChatContext').classList.add('visible');
  
  // Reset messages with quick actions
  const messagesContainer = document.getElementById('aiChatMessages');
  messagesContainer.innerHTML = `
    <div class="ai-chat-welcome">
      <span class="welcome-icon">✨</span>
      <p>What would you like me to do?</p>
      <div class="ai-chat-quick-actions">
        <button class="ai-quick-btn" data-prompt="Solve this step by step and explain each step clearly">🎯 Solve</button>
        <button class="ai-quick-btn" data-prompt="Explain what this means in simple terms">💡 Explain</button>
        <button class="ai-quick-btn" data-prompt="Check if this is correct and show me any mistakes">✓ Check</button>
        <button class="ai-quick-btn" data-prompt="Give me a hint to help me solve this myself">🔍 Hint</button>
      </div>
    </div>
  `;
  
  // Focus input
  document.getElementById('aiChatInput').focus();
}

function captureLassoImage() {
  if (!state.lassoSelection) return null;
  
  const bounds = state.lassoSelection.bounds;
  const pr = state.pixelRatio;
  const imageData = state.lassoSelection.imageData;
  
  if (!imageData) {
    console.error('No image data in lasso selection');
    return null;
  }
  
  console.log('Capturing lasso image, imageData size:', imageData.width, 'x', imageData.height);
  
  // Create a canvas with the selection content (at standard resolution for AI)
  const tempCanvas = document.createElement('canvas');
  const padding = 20;
  
  // Use the actual image dimensions (already at pixel ratio scale)
  const contentWidth = imageData.width;
  const contentHeight = imageData.height;
  
  tempCanvas.width = contentWidth + padding * 2;
  tempCanvas.height = contentHeight + padding * 2;
  const tempCtx = tempCanvas.getContext('2d');
  
  // Fill with appropriate background based on paper color
  // Try to detect paper color from various sources
  let paperColor = state.currentNotebook?.paperColor || state.paperColor || 'light';
  
  // Also check the page paper element's background for dark theme
  const pagePaper = document.getElementById('pagePaper');
  if (pagePaper) {
    const bgStyle = window.getComputedStyle(pagePaper).backgroundColor;
    if (bgStyle) {
      // Parse RGB values
      const match = bgStyle.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
      if (match) {
        const r = parseInt(match[1]);
        const g = parseInt(match[2]);
        const b = parseInt(match[3]);
        const brightness = (r + g + b) / 3;
        if (brightness < 100) {
          paperColor = 'dark';
        }
      }
    }
  }
  
  let bgColor = '#ffffff';
  if (paperColor === 'cream') bgColor = '#FDF8E8';
  else if (paperColor === 'dark') bgColor = '#2C2C2E';
  else if (paperColor === 'black') bgColor = '#1C1C1E';
  
  console.log('AI image background color:', bgColor, 'paper:', paperColor);
  
  tempCtx.fillStyle = bgColor;
  tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
  
  // Draw the selection content directly (no additional scaling needed)
  tempCtx.drawImage(imageData, padding, padding);
  
  console.log('Lasso image captured, size:', tempCanvas.width, 'x', tempCanvas.height);
  
  return tempCanvas.toDataURL('image/png');
}

function closeAIChat() {
  const popup = document.getElementById('aiChatPopup');
  const context = document.getElementById('aiChatContext');
  if (popup) popup.classList.remove('visible');
  if (context) context.classList.remove('visible');
  aiChatImage = null;
}

function sendAIChatMessage() {
  const input = document.getElementById('aiChatInput');
  const message = input.value.trim();
  
  if (!message) return;
  
  input.value = '';
  input.style.height = 'auto';
  
  const messagesContainer = document.getElementById('aiChatMessages');
  
  // Remove welcome message
  const welcome = messagesContainer.querySelector('.ai-chat-welcome');
  if (welcome) welcome.remove();
  
  // Add user message
  const userMsg = document.createElement('div');
  userMsg.className = 'ai-chat-message user';
  userMsg.textContent = message;
  messagesContainer.appendChild(userMsg);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  
  // Send to AI
  streamAIChatResponse(message);
  
  // Clear context after first message (image already sent)
  document.getElementById('aiChatContext').classList.remove('visible');
}

async function streamAIChatResponse(message) {
  const messagesContainer = document.getElementById('aiChatMessages');
  
  // Create message element for streaming
  const msgEl = document.createElement('div');
  msgEl.className = 'ai-chat-message assistant streaming';
  messagesContainer.appendChild(msgEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  
  let fullResponse = '';
  
  // Build conversation history
  const messages = aiChatHistory.map(h => ({
    role: h.role,
    content: h.content
  }));
  
  // Add current message with image if first message
  const isFirstMessage = aiChatHistory.length === 0;
  
  try {
    const response = await fetch('/api/assist/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: message,
        type: 'math',
        context: isFirstMessage ? '[User selected a region of their handwritten notes]' : null,
        image: isFirstMessage ? aiChatImage : null,
        conversationHistory: messages
      })
    });
    
    const contentType = response.headers.get('content-type');
    
    if (contentType && contentType.includes('application/json')) {
      const data = await response.json();
      msgEl.classList.remove('streaming');
      if (data.success && data.response) {
        fullResponse = data.response;
        msgEl.innerHTML = formatAIResponse(fullResponse);
      } else {
        msgEl.textContent = data.error || 'Sorry, I encountered an error.';
      }
    } else {
      // Stream response
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(data);
              if (parsed.content) {
                fullResponse += parsed.content;
                msgEl.innerHTML = formatAIResponse(fullResponse);
                messagesContainer.scrollTop = messagesContainer.scrollHeight;
              }
            } catch (e) {}
          }
        }
      }
      
      msgEl.classList.remove('streaming');
    }
    
    // Save to history
    aiChatHistory.push({ role: 'user', content: message });
    aiChatHistory.push({ role: 'assistant', content: fullResponse });
    
    // Clear the image reference after first message
    if (isFirstMessage) {
      aiChatImage = null;
    }
    
  } catch (error) {
    msgEl.classList.remove('streaming');
    msgEl.textContent = 'Sorry, I encountered an error. Please try again.';
  }
}

function initAIChatPopup() {
  const popup = document.getElementById('aiChatPopup');
  const closeBtn = document.getElementById('aiChatClose');
  const sendBtn = document.getElementById('aiChatSend');
  const input = document.getElementById('aiChatInput');
  const messagesContainer = document.getElementById('aiChatMessages');
  
  // Guard against missing elements
  if (!popup || !closeBtn || !sendBtn || !input || !messagesContainer) {
    console.warn('AI Chat popup elements not found');
    return;
  }
  
  closeBtn.addEventListener('click', closeAIChat);
  sendBtn.addEventListener('click', sendAIChatMessage);
  
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAIChatMessage();
    }
  });
  
  // Auto-resize textarea
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 80) + 'px';
  });
  
  // Quick action buttons
  messagesContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.ai-quick-btn');
    if (!btn) return;
    
    const prompt = btn.dataset.prompt;
    if (prompt) {
      input.value = prompt;
      sendAIChatMessage();
    }
  });
  
  // Make popup draggable
  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };
  
  const header = popup.querySelector('.ai-chat-header');
  if (header) {
    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('.ai-chat-close')) return;
      isDragging = true;
      const container = document.getElementById('canvasContainer');
      const containerRect = container.getBoundingClientRect();
      dragOffset = {
        x: e.clientX - containerRect.left - popup.offsetLeft + container.scrollLeft,
        y: e.clientY - containerRect.top - popup.offsetTop + container.scrollTop
      };
      popup.style.cursor = 'grabbing';
    });
  }
  
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const container = document.getElementById('canvasContainer');
    const containerRect = container.getBoundingClientRect();
    
    let newX = e.clientX - containerRect.left + container.scrollLeft - dragOffset.x + popup.offsetLeft;
    let newY = e.clientY - containerRect.top + container.scrollTop - dragOffset.y + popup.offsetTop;
    
    // Simpler calculation
    newX = e.clientX - containerRect.left - dragOffset.x + container.scrollLeft;
    newY = e.clientY - containerRect.top - dragOffset.y + container.scrollTop;
    
    // Keep within container
    newX = Math.max(10, Math.min(newX, container.clientWidth - 350));
    newY = Math.max(10, Math.min(newY, container.scrollHeight - 100));
    
    popup.style.left = newX + 'px';
    popup.style.top = newY + 'px';
  });
  
  document.addEventListener('mouseup', () => {
    isDragging = false;
    popup.style.cursor = '';
  });
}

// ========================================
// AI Selection Functions  
// ========================================

// Cache DOM elements for AI selection (performance)
let cachedSelectionBox = null;
let selectionAnimationFrame = null;

function startAISelection(e) {
  // Hide popup first before setting new selection values
  const popup = document.getElementById('aiPopup');
  popup.classList.remove('visible');
  
  // Cache DOM elements at start of selection
  cachedSelectionBox = document.getElementById('aiSelectionBox');
  
  const pos = getCanvasPosition(e);
  console.log('AI Selection starting at (logical):', pos, 'zoom:', state.zoom);
  
  state.isAiSelecting = true;
  state.aiSelectionStart = pos;
  state.aiSelectionEnd = pos;
  
  cachedSelectionBox.classList.add('active');
  updateSelectionBoxUI();
}

function updateAISelection(e) {
  if (!state.isAiSelecting) return;
  
  const pos = getCanvasPosition(e);
  state.aiSelectionEnd = pos;
  
  // Use requestAnimationFrame for smooth updates
  if (selectionAnimationFrame) {
    cancelAnimationFrame(selectionAnimationFrame);
  }
  selectionAnimationFrame = requestAnimationFrame(updateSelectionBoxUI);
}

function finishAISelection(e) {
  console.log('finishAISelection called, isAiSelecting:', state.isAiSelecting);
  if (!state.isAiSelecting) return;
  
  state.isAiSelecting = false;
  
  // Cancel any pending animation frame
  if (selectionAnimationFrame) {
    cancelAnimationFrame(selectionAnimationFrame);
    selectionAnimationFrame = null;
  }
  
  // Check if selection values exist
  if (!state.aiSelectionStart || !state.aiSelectionEnd) {
    console.log('No selection values, hiding');
    hideSelectionBox();
    return;
  }
  
  // Check if selection is large enough (minimum 10px to be more lenient)
  const width = Math.abs(state.aiSelectionEnd.x - state.aiSelectionStart.x);
  const height = Math.abs(state.aiSelectionEnd.y - state.aiSelectionStart.y);
  
  console.log('Selection size:', width, 'x', height);
  
  if (width < 10 || height < 10) {
    console.log('Selection too small, hiding');
    hideSelectionBox();
    return;
  }
  
  // Capture the selected region
  captureSelectionImage();
  console.log('After capture, aiSelectionImage exists:', !!state.aiSelectionImage);
  
  // Show the AI popup
  showAIPopup();
}

function updateSelectionBoxUI() {
  if (!state.aiSelectionStart || !state.aiSelectionEnd) return;
  if (!cachedSelectionBox) return;
  
  // Calculate selection bounds in canvas coordinates
  const startX = Math.min(state.aiSelectionStart.x, state.aiSelectionEnd.x);
  const startY = Math.min(state.aiSelectionStart.y, state.aiSelectionEnd.y);
  const width = Math.abs(state.aiSelectionEnd.x - state.aiSelectionStart.x);
  const height = Math.abs(state.aiSelectionEnd.y - state.aiSelectionStart.y);
  
  // Apply zoom to convert canvas coordinates to display coordinates
  // The selection box is inside the page-paper which is already scaled by zoom
  // So we just use the canvas coordinates directly (they'll be scaled by the parent's transform)
  cachedSelectionBox.style.left = startX + 'px';
  cachedSelectionBox.style.top = startY + 'px';
  cachedSelectionBox.style.width = width + 'px';
  cachedSelectionBox.style.height = height + 'px';
}

function captureSelectionImage() {
  if (!state.aiSelectionStart || !state.aiSelectionEnd) return;
  
  const startX = Math.min(state.aiSelectionStart.x, state.aiSelectionEnd.x);
  const startY = Math.min(state.aiSelectionStart.y, state.aiSelectionEnd.y);
  const width = Math.abs(state.aiSelectionEnd.x - state.aiSelectionStart.x);
  const height = Math.abs(state.aiSelectionEnd.y - state.aiSelectionStart.y);
  
  console.log('Selection start/end:', state.aiSelectionStart, state.aiSelectionEnd);
  console.log('Capture selection (logical):', { startX, startY, width, height });
  console.log('Current zoom:', state.zoom, 'pixelRatio:', state.pixelRatio);
  
  // Get the canvas rect and check for any offset
  const rect = state.canvas.getBoundingClientRect();
  const paperRect = document.getElementById('pagePaper').getBoundingClientRect();
  console.log('Canvas rect:', { left: rect.left, top: rect.top, width: rect.width, height: rect.height });
  console.log('Paper rect:', { left: paperRect.left, top: paperRect.top });
  console.log('Canvas offset in paper:', { x: rect.left - paperRect.left, y: rect.top - paperRect.top });
  
  // Account for HiDPI pixel ratio when reading from canvas
  const pr = state.pixelRatio;
  const srcX = Math.floor(startX * pr);
  const srcY = Math.floor(startY * pr);
  const srcWidth = Math.floor(width * pr);
  const srcHeight = Math.floor(height * pr);
  
  console.log('Source coords (with PR):', { srcX, srcY, srcWidth, srcHeight });
  console.log('Canvas size:', state.canvas.width, 'x', state.canvas.height);
  
  // Create a temporary canvas to extract the region with some padding
  const padding = 20 * pr;
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = srcWidth + padding * 2;
  tempCanvas.height = srcHeight + padding * 2;
  const tempCtx = tempCanvas.getContext('2d');
  
  // Fill with white background
  tempCtx.fillStyle = '#FFFFFF';
  tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
  
  // Copy the selected region from the high-res canvas (centered with padding)
  try {
    tempCtx.drawImage(
      state.canvas, 
      srcX, srcY, srcWidth, srcHeight,
      padding, padding, srcWidth, srcHeight
    );
    console.log('DrawImage succeeded');
  } catch (e) {
    console.error('DrawImage failed:', e);
  }
  
  // Check if the captured content has any non-white pixels
  const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
  let hasContent = false;
  let nonWhiteCount = 0;
  for (let i = 0; i < imageData.data.length; i += 4) {
    if (imageData.data[i] < 250 || imageData.data[i+1] < 250 || imageData.data[i+2] < 250) {
      hasContent = true;
      nonWhiteCount++;
    }
  }
  console.log('Has non-white content:', hasContent, 'Non-white pixels:', nonWhiteCount);
  
  // If no content detected, find where the actual content is on the canvas
  if (!hasContent) {
    console.log('No content in selection - scanning canvas for content...');
    const fullData = state.ctx.getImageData(0, 0, state.canvas.width, state.canvas.height);
    let minX = state.canvas.width, minY = state.canvas.height, maxX = 0, maxY = 0;
    let fullHasContent = false;
    
    for (let y = 0; y < state.canvas.height; y++) {
      for (let x = 0; x < state.canvas.width; x++) {
        const i = (y * state.canvas.width + x) * 4;
        // Check for non-transparent, non-white content
        if (fullData.data[i + 3] > 10 && // Has alpha
            (fullData.data[i] < 250 || fullData.data[i+1] < 250 || fullData.data[i+2] < 250)) {
          fullHasContent = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    
    if (fullHasContent) {
      console.log('Content bounds on canvas (physical px):', { minX, minY, maxX, maxY });
      console.log('Content bounds (logical px, divide by PR):', { 
        minX: minX / pr, minY: minY / pr, 
        maxX: maxX / pr, maxY: maxY / pr 
      });
      console.log('Your selection (logical):', { startX, startY, endX: startX + width, endY: startY + height });
    } else {
      console.log('Canvas appears empty - no drawn content found');
    }
  }
  
  state.aiSelectionImage = tempCanvas.toDataURL('image/png');
  state.aiContext = `[User selected a ${Math.round(width)}x${Math.round(height)} region of their handwritten notes]`;
  
  console.log('Captured image, size:', state.aiSelectionImage.length, 'bytes');
}

function showAIPopup() {
  const popup = document.getElementById('aiPopup');
  const selectionBox = document.getElementById('aiSelectionBox');
  const container = document.getElementById('canvasContainer');
  const containerRect = container.getBoundingClientRect();
  
  // Position popup near the selection
  const boxRect = selectionBox.getBoundingClientRect();
  let left = boxRect.right - containerRect.left + 10;
  let top = boxRect.top - containerRect.top;
  
  // Keep popup within bounds
  if (left + 280 > containerRect.width) {
    left = boxRect.left - containerRect.left - 290;
  }
  if (top + 300 > containerRect.height) {
    top = containerRect.height - 310;
  }
  if (top < 10) top = 10;
  if (left < 10) left = 10;
  
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
  popup.classList.add('visible');
  
  // Focus the input
  document.getElementById('aiPopupInput').focus();
}

function hideAIPopup() {
  document.getElementById('aiPopup').classList.remove('visible');
  hideSelectionBox();
}

function hideSelectionBox() {
  document.getElementById('aiSelectionBox').classList.remove('active');
  state.aiSelectionStart = null;
  state.aiSelectionEnd = null;
  cachedSelectionBox = null;
}

function handleAIAction(action, customQuery = '') {
  let prompt = '';
  
  switch (action) {
    // Quick Actions
    case 'solve':
      prompt = 'Solve this problem completely. Show every step clearly with explanations. If there are multiple methods, show the most efficient one.';
      break;
    case 'explain':
      prompt = 'Explain this concept or problem in detail. Start with the basics, then go deeper. Use examples to illustrate. Make it easy to understand.';
      break;
    case 'hint':
      prompt = 'Give me a helpful hint to solve this problem WITHOUT giving the full solution. Guide me in the right direction so I can figure it out myself.';
      break;
    case 'practice':
      prompt = 'Based on this problem/concept, generate 3 similar practice problems for me to try. Include the answers at the end (hidden by a spoiler note).';
      break;
    case 'summarize':
      prompt = 'Summarize the key concepts and formulas from this content. Create a concise study guide I can use for review.';
      break;
      
    // Algebra
    case 'solve-x':
      prompt = 'Solve this equation for x. Show each step clearly and explain what you are doing at each step. Verify the solution at the end.';
      break;
    case 'factor':
      prompt = 'Factor this expression completely. Show the factoring steps and explain the method used (e.g., common factor, difference of squares, grouping). Verify by expanding.';
      break;
    case 'simplify':
      prompt = 'Simplify this expression as much as possible. Combine like terms, reduce fractions, and show each simplification step.';
      break;
    case 'expand':
      prompt = 'Expand this expression. Distribute and multiply out all terms, showing each step.';
      break;
    
    // Calculus
    case 'derivative':
      prompt = 'Find the derivative of this function. State which differentiation rules you use (power rule, chain rule, product rule, etc.) and show each step.';
      break;
    case 'integral':
      prompt = 'Find the integral of this function. State the integration technique used and show each step. Don\'t forget the constant of integration for indefinite integrals.';
      break;
    case 'limit':
      prompt = 'Evaluate this limit. Show your approach (direct substitution, L\'Hôpital\'s rule, algebraic manipulation, etc.) and each step.';
      break;
    
    // Other
    case 'graph':
      prompt = 'Describe how to graph this function or equation. Identify key features: intercepts, asymptotes, domain, range, and general shape. Explain step by step.';
      break;
    case 'step-by-step':
      prompt = 'Solve this problem with detailed step-by-step instructions. Number each step, explain WHY you\'re doing each operation, and show all work clearly.';
      break;
    case 'check':
      prompt = 'Check if this work is correct. Verify each step, identify any errors, and show the correct solution if there are mistakes.';
      break;
    case 'explain':
      prompt = 'Explain this concept or problem in simple terms. What does it mean? Why is it done this way? Give examples if helpful.';
      break;
    
    case 'custom':
      prompt = customQuery;
      break;
    default:
      prompt = 'Please help me solve or understand this problem. Show your work step by step.';
  }
  
  // Get the captured image BEFORE opening panels (preserve reference)
  const imageToSend = state.aiSelectionImage;
  
  console.log('handleAIAction called');
  console.log('- action:', action);
  console.log('- aiSelectionImage exists:', !!state.aiSelectionImage);
  if (imageToSend) {
    console.log('- image size:', imageToSend.length, 'chars');
  }
  
  // Open AI panel if not open
  if (!state.aiPanelOpen) {
    state.aiPanelOpen = true;
    document.getElementById('aiPanel').classList.remove('hidden');
  }
  
  // Show context bar
  document.getElementById('aiContextBar').classList.add('visible');
  
  // Send to AI with the captured image
  sendToAI(prompt, imageToSend);
  
  // Hide popup but keep selection visible briefly
  document.getElementById('aiPopup').classList.remove('visible');
  setTimeout(hideSelectionBox, 1000);
}

// ========================================
// AI Panel
// ========================================

function initAIPanel() {
  const aiToggle = document.getElementById('aiToggle');
  const closeAi = document.getElementById('closeAi');
  const aiPanel = document.getElementById('aiPanel');
  const aiInput = document.getElementById('aiInput');
  const aiSend = document.getElementById('aiSend');
  
  // Toggle panel
  aiToggle.addEventListener('click', () => {
    state.aiPanelOpen = !state.aiPanelOpen;
    aiPanel.classList.toggle('hidden', !state.aiPanelOpen);
  });
  
  closeAi.addEventListener('click', () => {
    state.aiPanelOpen = false;
    aiPanel.classList.add('hidden');
  });
  
  // Quick action buttons
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sendToAI(btn.dataset.prompt);
    });
  });
  
  // Send message
  aiSend.addEventListener('click', sendAIMessage);
  
  aiInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAIMessage();
    }
  });
  
  // Auto-resize textarea
  aiInput.addEventListener('input', () => {
    aiInput.style.height = 'auto';
    aiInput.style.height = Math.min(aiInput.scrollHeight, 120) + 'px';
  });
  
  // Clear context
  document.getElementById('clearContext').addEventListener('click', () => {
    state.aiContext = null;
    document.getElementById('aiContextBar').classList.remove('visible');
  });
}

function sendAIMessage() {
  const input = document.getElementById('aiInput');
  const message = input.value.trim();
  
  if (!message) return;
  
  input.value = '';
  input.style.height = 'auto';
  
  sendToAI(message);
}

async function sendToAI(message, imageData = null) {
  const messagesContainer = document.getElementById('aiMessages');
  const welcome = document.getElementById('aiWelcome');
  
  // Hide welcome
  welcome.classList.add('hidden');
  
  // Add user message (with indicator if image is attached)
  const displayMessage = imageData ? `📷 ${message}` : message;
  addAIMessage('user', displayMessage);
  
  // Store original message for conversation history
  state.aiConversationHistory = state.aiConversationHistory || [];
  state.aiConversationHistory.push({ role: 'user', content: message });
  
  // Try streaming first, fall back to regular request
  const useStreaming = true;
  
  if (useStreaming) {
    await streamAIResponse(message, imageData);
  } else {
    await regularAIRequest(message, imageData);
  }
  
  // Clear context and image after use
  state.aiContext = null;
  state.aiSelectionImage = null;
  document.getElementById('aiContextBar').classList.remove('visible');
}

async function streamAIResponse(message, imageData = null) {
  const messagesContainer = document.getElementById('aiMessages');
  
  // Create message element for streaming
  const messageEl = document.createElement('div');
  messageEl.className = 'ai-message assistant streaming';
  messageEl.innerHTML = '<span class="cursor-blink">▊</span>';
  messagesContainer.appendChild(messageEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  
  let fullResponse = '';
  
  try {
    const response = await fetch('/api/assist/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: message,
        type: detectContentType(message),
        context: state.aiContext,
        image: imageData,
        conversationHistory: state.aiConversationHistory.slice(-10)
      })
    });
    
    // Check content type - if JSON, it's a fallback response
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const data = await response.json();
      messageEl.classList.remove('streaming');
      if (data.success && data.response) {
        fullResponse = data.response;
        messageEl.innerHTML = formatAIResponse(fullResponse);
        addMessageActions(messageEl, fullResponse);
        addCodeCopyButtons(messageEl);
        state.aiConversationHistory.push({ role: 'assistant', content: fullResponse });
        state.aiMessages.push({ role: 'assistant', content: fullResponse });
      } else {
        messageEl.innerHTML = formatAIResponse(data.response || 'I received your message but couldn\'t generate a response.');
      }
      return;
    }
    
    // Check if streaming is supported
    if (!response.ok || !response.body) {
      messageEl.remove();
      await regularAIRequest(message, imageData);
      return;
    }
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') {
            break;
          }
          try {
            const parsed = JSON.parse(data);
            if (parsed.content) {
              fullResponse += parsed.content;
              messageEl.innerHTML = formatAIResponse(fullResponse) + '<span class="cursor-blink">▊</span>';
              messagesContainer.scrollTop = messagesContainer.scrollHeight;
            } else if (parsed.error) {
              throw new Error(parsed.error);
            }
          } catch (e) {
            // Ignore parse errors for incomplete chunks
          }
        }
      }
    }
    
    // Finalize message
    messageEl.classList.remove('streaming');
    if (fullResponse) {
      messageEl.innerHTML = formatAIResponse(fullResponse);
      addMessageActions(messageEl, fullResponse);
      state.aiConversationHistory.push({ role: 'assistant', content: fullResponse });
      state.aiMessages.push({ role: 'assistant', content: fullResponse });
      addCodeCopyButtons(messageEl);
    } else {
      messageEl.remove();
      await regularAIRequest(message, imageData);
    }
    
  } catch (error) {
    console.error('Streaming error:', error);
    messageEl.remove();
    await regularAIRequest(message, imageData);
  }
}

async function regularAIRequest(message, imageData = null) {
  const typingId = showTypingIndicator();
  
  try {
    const response = await fetch('/api/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: message,
        type: detectContentType(message),
        context: state.aiContext,
        image: imageData,
        conversationHistory: state.aiConversationHistory.slice(-10)
      })
    });
    
    const data = await response.json();
    removeTypingIndicator(typingId);
    
    if (data.success && data.response) {
      addAIMessage('assistant', data.response);
      state.aiConversationHistory.push({ role: 'assistant', content: data.response });
    } else if (data.error) {
      addAIMessage('assistant', `⚠️ ${data.error}`);
    } else {
      addAIMessage('assistant', 'Sorry, I encountered an error. Please try again.');
    }
  } catch (error) {
    removeTypingIndicator(typingId);
    console.error('AI Request error:', error);
    addAIMessage('assistant', `⚠️ **Connection Error**\n\nCouldn't connect to the AI service. Please make sure:\n\n1. The server is running\n2. Your OpenAI API key is configured in the \`.env\` file\n3. You have an internet connection\n\n*Tip: Create a \`.env\` file in the project root with:*\n\`\`\`\nOPENAI_API_KEY=your_api_key_here\n\`\`\``);
  }
}

function addAIMessage(role, content) {
  const messagesContainer = document.getElementById('aiMessages');
  const rawContent = content; // Store original content
  
  const messageEl = document.createElement('div');
  messageEl.className = `ai-message ${role}`;
  
  // Parse markdown-like formatting
  const formattedContent = formatAIResponse(content);
  messageEl.innerHTML = formattedContent;
  
  messagesContainer.appendChild(messageEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  
  // Add action buttons for assistant messages
  if (role === 'assistant') {
    addMessageActions(messageEl, rawContent);
    addCodeCopyButtons(messageEl);
  }
  
  state.aiMessages.push({ role, content: rawContent });
}

function addMessageActions(messageEl, rawContent) {
  const actionsDiv = document.createElement('div');
  actionsDiv.className = 'ai-message-actions';
  actionsDiv.innerHTML = `
    <button class="ai-action-btn" data-action="copy" title="Copy response">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
      </svg>
    </button>
    <button class="ai-action-btn" data-action="regenerate" title="Regenerate response">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M1 4v6h6"></path>
        <path d="M23 20v-6h-6"></path>
        <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
      </svg>
    </button>
    <button class="ai-action-btn" data-action="insert" title="Insert into notes">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 5v14M5 12h14"></path>
      </svg>
    </button>
  `;
  
  // Handle action clicks
  actionsDiv.querySelectorAll('.ai-action-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      
      if (action === 'copy') {
        await navigator.clipboard.writeText(rawContent);
        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        setTimeout(() => {
          btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
        }, 2000);
      } else if (action === 'regenerate') {
        // Get the last user message and resend
        const lastUserMsg = state.aiConversationHistory.filter(m => m.role === 'user').pop();
        if (lastUserMsg) {
          // Remove this message
          messageEl.remove();
          state.aiConversationHistory.pop(); // Remove assistant response
          // Resend
          sendToAI(lastUserMsg.content);
        }
      } else if (action === 'insert') {
        // Insert as text note on canvas
        insertAIResponseToCanvas(rawContent);
      }
    });
  });
  
  messageEl.appendChild(actionsDiv);
}

function addCodeCopyButtons(messageEl) {
  messageEl.querySelectorAll('pre code').forEach(codeBlock => {
    const pre = codeBlock.parentElement;
    if (pre.querySelector('.code-copy-btn')) return; // Already has button
    
    const copyBtn = document.createElement('button');
    copyBtn.className = 'code-copy-btn';
    copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
    copyBtn.title = 'Copy code';
    
    copyBtn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(codeBlock.textContent);
      copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>';
      setTimeout(() => {
        copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
      }, 2000);
    });
    
    pre.style.position = 'relative';
    pre.appendChild(copyBtn);
  });
}

function insertAIResponseToCanvas(content) {
  // Create a text item with the AI response
  const textItem = {
    id: Date.now(),
    x: 50,
    y: 50,
    text: content,
    fontSize: 14,
    color: '#333333',
    width: state.canvasWidth - 100
  };
  
  state.textItems.push(textItem);
  renderTextItems();
  saveHistory();
}

function formatAIResponse(text) {
  // Escape HTML to prevent XSS (but preserve our formatting)
  text = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  
  // Parse and render graph blocks FIRST (before code block handling)
  text = text.replace(/```graph\n([\s\S]*?)```/g, (match, graphConfig) => {
    return renderGraph(graphConfig);
  });
  
  // Code blocks with language hint (```language\ncode```)
  text = text.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
    const langClass = lang ? ` class="language-${lang}"` : '';
    return `<pre><code${langClass}>${code.trim()}</code></pre>`;
  });
  
  // Inline code
  text = text.replace(/`([^`]+)`/g, '<code class="inline">$1</code>');
  
  // Headers (must be at start of line)
  text = text.replace(/^### (.+)$/gm, '<h4>$1</h4>');
  text = text.replace(/^## (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^# (.+)$/gm, '<h2>$1</h2>');
  
  // Bold and italic
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/_(.+?)_/g, '<em>$1</em>');
  
  // Strikethrough
  text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');
  
  // Horizontal rule
  text = text.replace(/^---$/gm, '<hr>');
  text = text.replace(/^\*\*\*$/gm, '<hr>');
  
  // Blockquotes
  text = text.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
  // Merge consecutive blockquotes
  text = text.replace(/<\/blockquote>\n<blockquote>/g, '\n');
  
  // Unordered lists (-, *, •)
  text = text.replace(/^[\-\*•] (.+)$/gm, '<li>$1</li>');
  // Wrap consecutive <li> in <ul>
  text = text.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');
  
  // Ordered lists (1. 2. etc)
  text = text.replace(/^\d+\. (.+)$/gm, '<oli>$1</oli>');
  // Wrap consecutive <oli> in <ol>
  text = text.replace(/(<oli>.*<\/oli>\n?)+/g, (match) => {
    return '<ol>' + match.replace(/<\/?oli>/g, (tag) => tag.replace('oli', 'li')) + '</ol>';
  });
  
  // Math expressions - Handle LaTeX-style notations
  // Display math: \[ ... \] (convert to readable block)
  text = text.replace(/\\\[\s*([\s\S]*?)\s*\\\]/g, (match, math) => {
    return '<div class="math-block">' + formatLatexMath(math) + '</div>';
  });
  
  // Inline math: \( ... \) (convert to readable inline)
  text = text.replace(/\\\(\s*([\s\S]*?)\s*\\\)/g, (match, math) => {
    return '<span class="math-inline">' + formatLatexMath(math) + '</span>';
  });
  
  // Display math: $$...$$ (alternative notation)
  text = text.replace(/\$\$([^$]+)\$\$/g, (match, math) => {
    return '<div class="math-block">' + formatLatexMath(math) + '</div>';
  });
  
  // Inline math: $...$ (alternative notation)
  text = text.replace(/\$([^$]+)\$/g, (match, math) => {
    return '<span class="math-inline">' + formatLatexMath(math) + '</span>';
  });
  
  // Links [text](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  
  // Tables
  text = formatTables(text);
  
  // Paragraphs - convert double newlines to paragraph breaks
  text = text.replace(/\n\n+/g, '</p><p>');
  
  // Single newlines to <br> (preserve structure)
  // First, temporarily protect block-level elements
  text = text.replace(/<\/(pre|ul|ol|blockquote|table|div)>\n/g, '</$1>|||BLOCK|||');
  text = text.replace(/<(hr)>\n/g, '<$1>|||BLOCK|||');
  text = text.replace(/<\/h(\d)>\n/g, '</h$1>|||BLOCK|||');
  text = text.replace(/<\/li>\n/g, '</li>|||LI|||');
  text = text.replace(/<\/p>\n/g, '</p>|||BLOCK|||');
  
  // Convert remaining newlines to <br>
  text = text.replace(/\n/g, '<br>');
  
  // Restore block separators
  text = text.replace(/\|\|\|BLOCK\|\|\|/g, '\n');
  text = text.replace(/\|\|\|LI\|\|\|/g, '');
  
  // Wrap in paragraph if not already wrapped
  if (!text.startsWith('<')) {
    text = '<p>' + text + '</p>';
  }
  
  // Clean up empty paragraphs
  text = text.replace(/<p><\/p>/g, '');
  text = text.replace(/<p>(<(?:ul|ol|pre|h\d|blockquote|hr|div))/g, '$1');
  text = text.replace(/(<\/(?:ul|ol|pre|h\d|blockquote|div)>)<\/p>/g, '$1');
  
  return text;
}

// Convert LaTeX math notation to readable format
function formatLatexMath(math) {
  // Common LaTeX commands to readable symbols
  const replacements = [
    // Greek letters
    [/\\alpha/g, 'α'], [/\\beta/g, 'β'], [/\\gamma/g, 'γ'], [/\\delta/g, 'δ'],
    [/\\epsilon/g, 'ε'], [/\\zeta/g, 'ζ'], [/\\eta/g, 'η'], [/\\theta/g, 'θ'],
    [/\\iota/g, 'ι'], [/\\kappa/g, 'κ'], [/\\lambda/g, 'λ'], [/\\mu/g, 'μ'],
    [/\\nu/g, 'ν'], [/\\xi/g, 'ξ'], [/\\pi/g, 'π'], [/\\rho/g, 'ρ'],
    [/\\sigma/g, 'σ'], [/\\tau/g, 'τ'], [/\\upsilon/g, 'υ'], [/\\phi/g, 'φ'],
    [/\\chi/g, 'χ'], [/\\psi/g, 'ψ'], [/\\omega/g, 'ω'],
    [/\\Gamma/g, 'Γ'], [/\\Delta/g, 'Δ'], [/\\Theta/g, 'Θ'], [/\\Lambda/g, 'Λ'],
    [/\\Xi/g, 'Ξ'], [/\\Pi/g, 'Π'], [/\\Sigma/g, 'Σ'], [/\\Phi/g, 'Φ'],
    [/\\Psi/g, 'Ψ'], [/\\Omega/g, 'Ω'],
    
    // Operators and symbols
    [/\\cdot/g, '·'], [/\\times/g, '×'], [/\\div/g, '÷'],
    [/\\pm/g, '±'], [/\\mp/g, '∓'],
    [/\\leq/g, '≤'], [/\\geq/g, '≥'], [/\\neq/g, '≠'],
    [/\\approx/g, '≈'], [/\\equiv/g, '≡'], [/\\sim/g, '∼'],
    [/\\propto/g, '∝'],
    [/\\infty/g, '∞'], [/\\partial/g, '∂'],
    [/\\nabla/g, '∇'], [/\\forall/g, '∀'], [/\\exists/g, '∃'],
    [/\\in/g, '∈'], [/\\notin/g, '∉'], [/\\subset/g, '⊂'], [/\\supset/g, '⊃'],
    [/\\cup/g, '∪'], [/\\cap/g, '∩'],
    [/\\emptyset/g, '∅'],
    [/\\rightarrow/g, '→'], [/\\leftarrow/g, '←'], [/\\Rightarrow/g, '⇒'],
    [/\\Leftarrow/g, '⇐'], [/\\leftrightarrow/g, '↔'], [/\\Leftrightarrow/g, '⇔'],
    [/\\to/g, '→'],
    
    // Functions
    [/\\sqrt\{([^}]+)\}/g, '√($1)'],
    [/\\sqrt\[(\d+)\]\{([^}]+)\}/g, '$1√($2)'],
    [/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)'],
    [/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)'],
    
    // Exponents and subscripts
    [/\^{([^}]+)}/g, '^($1)'],
    [/\^(\d)/g, '^$1'],
    [/\^([a-zA-Z])/g, '^$1'],
    [/_\{([^}]+)\}/g, '_($1)'],
    [/_(\d)/g, '_$1'],
    [/_([a-zA-Z])/g, '_$1'],
    
    // Trigonometric functions
    [/\\sin/g, 'sin'], [/\\cos/g, 'cos'], [/\\tan/g, 'tan'],
    [/\\csc/g, 'csc'], [/\\sec/g, 'sec'], [/\\cot/g, 'cot'],
    [/\\arcsin/g, 'arcsin'], [/\\arccos/g, 'arccos'], [/\\arctan/g, 'arctan'],
    [/\\sinh/g, 'sinh'], [/\\cosh/g, 'cosh'], [/\\tanh/g, 'tanh'],
    
    // Logarithms and exponentials
    [/\\log/g, 'log'], [/\\ln/g, 'ln'], [/\\exp/g, 'exp'],
    
    // Limits, sums, integrals
    [/\\lim/g, 'lim'], [/\\sum/g, '∑'], [/\\prod/g, '∏'],
    [/\\int/g, '∫'], [/\\iint/g, '∬'], [/\\iiint/g, '∭'],
    [/\\oint/g, '∮'],
    
    // Brackets
    [/\\left\(/g, '('], [/\\right\)/g, ')'],
    [/\\left\[/g, '['], [/\\right\]/g, ']'],
    [/\\left\\{/g, '{'], [/\\right\\}/g, '}'],
    [/\\left\|/g, '|'], [/\\right\|/g, '|'],
    [/\\lfloor/g, '⌊'], [/\\rfloor/g, '⌋'],
    [/\\lceil/g, '⌈'], [/\\rceil/g, '⌉'],
    
    // Spacing and misc
    [/\\,/g, ' '], [/\\;/g, ' '], [/\\:/g, ' '], [/\\!/g, ''],
    [/\\quad/g, '  '], [/\\qquad/g, '    '],
    [/\\text\{([^}]+)\}/g, '$1'],
    [/\\mathrm\{([^}]+)\}/g, '$1'],
    [/\\mathbf\{([^}]+)\}/g, '$1'],
    [/\\mathit\{([^}]+)\}/g, '$1'],
    [/\\ /g, ' '],
    
    // Clean up remaining braces
    [/\{/g, ''], [/\}/g, ''],
  ];
  
  let result = math;
  for (const [pattern, replacement] of replacements) {
    result = result.replace(pattern, replacement);
  }
  
  // Clean up extra whitespace
  result = result.replace(/\s+/g, ' ').trim();
  
  return result;
}

function renderGraph(configText) {
  try {
    // Parse configuration
    const config = {};
    configText.split('\n').forEach(line => {
      const match = line.match(/^(\w+):\s*(.+)$/);
      if (match) {
        config[match[1]] = match[2].trim();
      }
    });
    
    // Set defaults
    const type = config.type || 'line';
    const title = config.title || 'Graph';
    const xLabel = config.xLabel || 'x';
    const yLabel = config.yLabel || 'y';
    let xMin = parseFloat(config.xMin) || -10;
    let xMax = parseFloat(config.xMax) || 10;
    let yMin = parseFloat(config.yMin) || -10;
    let yMax = parseFloat(config.yMax) || 10;
    let functions = config.functions ? config.functions.split(',').map(f => {
      // Strip HTML tags and normalize Unicode characters in function strings
      return f.trim()
        .replace(/<[^>]*>/g, '')  // Remove HTML tags like <em>, </em>
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
        .replace(/−/g, '-')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/⁴/g, '^4')
        .replace(/π/g, 'pi');
    }) : [];
    
    // Fallback: try to extract function from title if no functions specified
    if (functions.length === 0 && title) {
      // Strip HTML from title first
      const cleanTitle = title.replace(/<[^>]*>/g, '');
      const titleMatch = cleanTitle.match(/[fy]\s*\([x]\)\s*=\s*(.+)$/i) || 
                        cleanTitle.match(/graph\s+of\s+(.+)$/i) ||
                        cleanTitle.match(/=\s*(.+)$/);
      if (titleMatch) {
        let extractedFunc = titleMatch[1].trim()
          .replace(/−/g, '-')
          .replace(/×/g, '*')
          .replace(/÷/g, '/')
          .replace(/²/g, '^2')
          .replace(/³/g, '^3')
          .replace(/⁴/g, '^4')
          .replace(/π/g, 'pi');
        functions = [extractedFunc];
      }
    }
    
    const showGrid = config.grid !== 'false';
    const showLegend = config.legend !== 'false' && functions.length > 0;
    
    // Parse data points if provided
    let dataPoints = [];
    if (config.data) {
      try {
        dataPoints = JSON.parse(config.data.replace(/\(/g, '[').replace(/\)/g, ']'));
      } catch (e) {
        // Try parsing as simple format: x1,y1;x2,y2
        dataPoints = config.data.split(';').map(p => {
          const [x, y] = p.split(',').map(Number);
          return [x, y];
        }).filter(p => !isNaN(p[0]) && !isNaN(p[1]));
      }
    }
    
    // Auto-scale if data points exist
    if (dataPoints.length > 0) {
      const xs = dataPoints.map(p => p[0]);
      const ys = dataPoints.map(p => p[1]);
      const dataXMin = Math.min(...xs);
      const dataXMax = Math.max(...xs);
      const dataYMin = Math.min(...ys);
      const dataYMax = Math.max(...ys);
      const paddingX = (dataXMax - dataXMin) * 0.1 || 1;
      const paddingY = (dataYMax - dataYMin) * 0.1 || 1;
      
      if (!config.xMin) xMin = dataXMin - paddingX;
      if (!config.xMax) xMax = dataXMax + paddingX;
      if (!config.yMin) yMin = dataYMin - paddingY;
      if (!config.yMax) yMax = dataYMax + paddingY;
    }
    
    // SVG dimensions
    const width = 450;
    const height = 320;
    const padding = { top: 40, right: showLegend ? 100 : 20, bottom: 50, left: 55 };
    const graphWidth = width - padding.left - padding.right;
    const graphHeight = height - padding.top - padding.bottom;
    
    // Scale functions
    const scaleX = (x) => padding.left + ((x - xMin) / (xMax - xMin)) * graphWidth;
    const scaleY = (y) => height - padding.bottom - ((y - yMin) / (yMax - yMin)) * graphHeight;
    
    // Generate SVG with better styling
    let svg = `<svg class="ai-graph" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
    
    // Definitions for gradients and filters
    svg += `<defs>
      <linearGradient id="gridGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#f8fafc"/>
        <stop offset="100%" style="stop-color:#f1f5f9"/>
      </linearGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="1" stdDeviation="2" flood-opacity="0.1"/>
      </filter>
    </defs>`;
    
    // Background with rounded corners
    svg += `<rect x="${padding.left}" y="${padding.top}" width="${graphWidth}" height="${graphHeight}" fill="url(#gridGrad)" stroke="#e2e8f0" rx="4"/>`;
    
    // Grid lines
    if (showGrid) {
      const numGridX = 10;
      const numGridY = 8;
      
      for (let i = 0; i <= numGridX; i++) {
        const x = padding.left + (i / numGridX) * graphWidth;
        svg += `<line x1="${x}" y1="${padding.top}" x2="${x}" y2="${height - padding.bottom}" stroke="#e2e8f0" stroke-width="0.5" stroke-dasharray="${i % 2 === 0 ? 'none' : '2,2'}"/>`;
      }
      
      for (let i = 0; i <= numGridY; i++) {
        const y = padding.top + (i / numGridY) * graphHeight;
        svg += `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="#e2e8f0" stroke-width="0.5" stroke-dasharray="${i % 2 === 0 ? 'none' : '2,2'}"/>`;
      }
    }
    
    // Axes
    const axisColor = '#64748b';
    const xAxisY = (yMin <= 0 && yMax >= 0) ? scaleY(0) : height - padding.bottom;
    const yAxisX = (xMin <= 0 && xMax >= 0) ? scaleX(0) : padding.left;
    
    // X-axis
    svg += `<line x1="${padding.left}" y1="${xAxisY}" x2="${width - padding.right}" y2="${xAxisY}" stroke="${axisColor}" stroke-width="1.5"/>`;
    // Arrow for x-axis
    svg += `<polygon points="${width - padding.right},${xAxisY} ${width - padding.right - 6},${xAxisY - 4} ${width - padding.right - 6},${xAxisY + 4}" fill="${axisColor}"/>`;
    
    // Y-axis
    svg += `<line x1="${yAxisX}" y1="${padding.top}" x2="${yAxisX}" y2="${height - padding.bottom}" stroke="${axisColor}" stroke-width="1.5"/>`;
    // Arrow for y-axis
    svg += `<polygon points="${yAxisX},${padding.top} ${yAxisX - 4},${padding.top + 6} ${yAxisX + 4},${padding.top + 6}" fill="${axisColor}"/>`;
    
    // Axis labels with better positioning
    svg += `<text x="${width / 2}" y="${height - 10}" text-anchor="middle" font-size="13" font-weight="500" fill="#475569">${xLabel}</text>`;
    svg += `<text x="15" y="${height / 2}" text-anchor="middle" font-size="13" font-weight="500" fill="#475569" transform="rotate(-90, 15, ${height / 2})">${yLabel}</text>`;
    
    // Title with better styling
    svg += `<text x="${width / 2}" y="22" text-anchor="middle" font-size="15" font-weight="600" fill="#1e293b">${title}</text>`;
    
    // Axis tick labels
    const xStep = (xMax - xMin) / 5;
    const yStep = (yMax - yMin) / 5;
    
    for (let i = 0; i <= 5; i++) {
      const xVal = xMin + i * xStep;
      const yVal = yMin + i * yStep;
      const x = scaleX(xVal);
      const y = scaleY(yVal);
      
      // Format numbers nicely
      const formatNum = (n) => Math.abs(n) >= 1000 || (Math.abs(n) < 0.01 && n !== 0) 
        ? n.toExponential(1) 
        : parseFloat(n.toFixed(2)).toString();
      
      svg += `<text x="${x}" y="${height - padding.bottom + 18}" text-anchor="middle" font-size="10" fill="#64748b">${formatNum(xVal)}</text>`;
      svg += `<text x="${padding.left - 8}" y="${y + 3}" text-anchor="end" font-size="10" fill="#64748b">${formatNum(yVal)}</text>`;
      
      // Tick marks
      svg += `<line x1="${x}" y1="${height - padding.bottom}" x2="${x}" y2="${height - padding.bottom + 4}" stroke="${axisColor}" stroke-width="1"/>`;
      svg += `<line x1="${padding.left - 4}" y1="${y}" x2="${padding.left}" y2="${y}" stroke="${axisColor}" stroke-width="1"/>`;
    }
    
    // Color palette
    const colors = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16'];
    
    // Plot functions
    functions.forEach((funcStr, idx) => {
      const color = colors[idx % colors.length];
      const points = [];
      const numPoints = 300;
      
      for (let i = 0; i <= numPoints; i++) {
        const x = xMin + (i / numPoints) * (xMax - xMin);
        try {
          const y = evaluateFunction(funcStr, x);
          if (isFinite(y) && y >= yMin - (yMax - yMin) && y <= yMax + (yMax - yMin)) {
            points.push({ 
              x: scaleX(x), 
              y: Math.max(padding.top, Math.min(height - padding.bottom, scaleY(y))),
              inBounds: y >= yMin && y <= yMax
            });
          } else {
            points.push(null);
          }
        } catch (e) {
          points.push(null);
        }
      }
      
      // Draw area fill for 'area' type
      if (type === 'area') {
        let areaPath = '';
        let drawing = false;
        let startX = 0;
        
        points.forEach((point, i) => {
          if (point === null || !point.inBounds) {
            if (drawing) {
              areaPath += `L ${points[i-1].x} ${scaleY(0)} Z `;
              drawing = false;
            }
          } else if (!drawing) {
            areaPath += `M ${point.x} ${scaleY(0)} L ${point.x} ${point.y} `;
            startX = point.x;
            drawing = true;
          } else {
            areaPath += `L ${point.x} ${point.y} `;
          }
        });
        
        if (drawing && points.length > 0) {
          const lastPoint = points[points.length - 1];
          if (lastPoint) {
            areaPath += `L ${lastPoint.x} ${scaleY(0)} Z`;
          }
        }
        
        if (areaPath) {
          svg += `<path d="${areaPath}" fill="${color}" fill-opacity="0.2"/>`;
        }
      }
      
      // Draw the line
      let pathD = '';
      let drawing = false;
      
      points.forEach((point) => {
        if (point === null) {
          drawing = false;
        } else if (!drawing) {
          pathD += `M ${point.x} ${point.y} `;
          drawing = true;
        } else {
          pathD += `L ${point.x} ${point.y} `;
        }
      });
      
      if (pathD) {
        svg += `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#shadow)"/>`;
      }
    });
    
    // Plot data points
    if (dataPoints.length > 0) {
      const pointColor = colors[functions.length % colors.length];
      
      if (type === 'bar') {
        const barWidth = graphWidth / dataPoints.length * 0.7;
        dataPoints.forEach((point, i) => {
          const x = scaleX(point[0]) - barWidth / 2;
          const y = scaleY(point[1]);
          const barHeight = scaleY(0) - y;
          svg += `<rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" fill="${pointColor}" fill-opacity="0.8" rx="2"/>`;
        });
      } else {
        // Scatter or line with data points
        if (type === 'line' || type === 'area') {
          let pathD = dataPoints.map((p, i) => 
            `${i === 0 ? 'M' : 'L'} ${scaleX(p[0])} ${scaleY(p[1])}`
          ).join(' ');
          svg += `<path d="${pathD}" fill="none" stroke="${pointColor}" stroke-width="2" stroke-linecap="round"/>`;
        }
        
        // Draw points
        dataPoints.forEach(point => {
          const x = scaleX(point[0]);
          const y = scaleY(point[1]);
          svg += `<circle cx="${x}" cy="${y}" r="5" fill="${pointColor}" stroke="white" stroke-width="2" filter="url(#shadow)"/>`;
        });
      }
    }
    
    // Legend
    if (showLegend) {
      const legendX = width - padding.right + 10;
      const legendY = padding.top + 10;
      
      functions.forEach((funcStr, idx) => {
        const color = colors[idx % colors.length];
        const y = legendY + idx * 22;
        
        svg += `<line x1="${legendX}" y1="${y}" x2="${legendX + 20}" y2="${y}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
        svg += `<text x="${legendX + 28}" y="${y + 4}" font-size="11" fill="#475569">${funcStr.length > 12 ? funcStr.slice(0, 12) + '…' : funcStr}</text>`;
      });
    }
    
    svg += '</svg>';
    
    // Generate unique ID for this graph
    const graphId = 'graph-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    
    // Store graph config for adding to page
    const graphData = JSON.stringify({
      functions,
      dataPoints,
      xMin, xMax, yMin, yMax,
      title, xLabel, yLabel,
      type, showGrid
    }).replace(/"/g, '&quot;');
    
    // Create Desmos-compatible function string
    const desmosFunc = functions.length > 0 ? functions[0] : '';
    const desmosData = JSON.stringify({ func: desmosFunc, xMin, xMax, yMin, yMax }).replace(/"/g, '&quot;');
    
    return `<div class="graph-container" id="${graphId}">
      ${svg}
      <div class="graph-actions">
        <button class="graph-action-btn graph-desmos-btn" onclick="openDesmosFromGraph('${desmosData}')" title="Open in Desmos Calculator">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <path d="M8 12h8M12 8v8"/>
          </svg>
          Open in Desmos
        </button>
        <button class="graph-action-btn" onclick="addGraphToPage('${graphId}', '${graphData}')" title="Add to page">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Add to Page
        </button>
      </div>
    </div>`;
  } catch (error) {
    console.error('Graph rendering error:', error);
    return `<div class="graph-error">⚠️ Could not render graph: ${error.message}</div>`;
  }
}

// Add graph to the canvas page as a draggable/resizable object
function addGraphToPage(graphId, graphDataStr) {
  try {
    const graphData = JSON.parse(graphDataStr.replace(/&quot;/g, '"'));
    
    // Default graph dimensions
    const graphWidth = 350;
    const graphHeight = 250;
    
    // Position in upper-left area of visible canvas
    const x = 50;
    const y = 50;
    
    // Create graph object
    const graphObject = {
      id: 'graph-' + Date.now(),
      x: x,
      y: y,
      width: graphWidth,
      height: graphHeight,
      data: graphData
    };
    
    // Add to graph objects array
    state.graphObjects.push(graphObject);
    
    // Select the new graph
    state.selectedGraph = graphObject;
    
    // Clear graph canvas and draw all graphs
    redrawCanvasWithGraphs();
    
    // Close the AI chat popup
    closeAIChat();
    clearLassoSelection();
    
    // Show success feedback
    showToast('Graph added! Drag to move, use corners to resize.');
  } catch (error) {
    console.error('Error adding graph to page:', error);
    showToast('Error adding graph: ' + error.message);
  }
}

// Draw a graph object on the graph overlay canvas
function drawGraphObject(graph, isSelected = false) {
  if (!state.graphCtx) return;
  
  const ctx = state.graphCtx;
  const pr = state.pixelRatio;
  const { x, y, width, height, data } = graph;
  
  const padding = { top: 30, right: 15, bottom: 40, left: 45 };
  
  ctx.save();
  // Apply pixel ratio transform
  ctx.setTransform(pr, 0, 0, pr, 0, 0);
  
  // Draw white background with shadow
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.12)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillRect(x, y, width, height);
  ctx.shadowColor = 'transparent';
  
  // Draw border (blue if selected)
  ctx.strokeStyle = isSelected ? '#3b82f6' : '#e2e8f0';
  ctx.lineWidth = isSelected ? 2 : 1;
  ctx.strokeRect(x, y, width, height);
  
  // Graph area
  const gx = x + padding.left;
  const gy = y + padding.top;
  const gw = width - padding.left - padding.right;
  const gh = height - padding.top - padding.bottom;
  
  if (gw <= 0 || gh <= 0) {
    ctx.restore();
    return;
  }
  
  // Scale values
  const { xMin, xMax, yMin, yMax, functions, title } = data;
  const scaleX = (val) => gx + ((val - xMin) / (xMax - xMin)) * gw;
  const scaleY = (val) => gy + gh - ((val - yMin) / (yMax - yMin)) * gh;
  
  // Draw graph background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(gx, gy, gw, gh);
  
  // Draw grid
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= 10; i++) {
    const xPos = gx + (i / 10) * gw;
    const yPos = gy + (i / 10) * gh;
    ctx.beginPath();
    ctx.moveTo(xPos, gy);
    ctx.lineTo(xPos, gy + gh);
    ctx.stroke();
    if (i <= 8) {
      ctx.beginPath();
      ctx.moveTo(gx, yPos);
      ctx.lineTo(gx + gw, yPos);
      ctx.stroke();
    }
  }
  
  // Draw axes
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  
  // X-axis
  const xAxisY = (yMin <= 0 && yMax >= 0) ? scaleY(0) : gy + gh;
  ctx.beginPath();
  ctx.moveTo(gx, xAxisY);
  ctx.lineTo(gx + gw, xAxisY);
  ctx.stroke();
  
  // Y-axis
  const yAxisX = (xMin <= 0 && xMax >= 0) ? scaleX(0) : gx;
  ctx.beginPath();
  ctx.moveTo(yAxisX, gy);
  ctx.lineTo(yAxisX, gy + gh);
  ctx.stroke();
  
  // Draw axis labels
  const fontSize = Math.max(8, Math.min(11, width / 40));
  ctx.fillStyle = '#64748b';
  ctx.font = `${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  
  // X-axis labels
  for (let i = 0; i <= 5; i++) {
    const val = xMin + (i / 5) * (xMax - xMin);
    const xPos = scaleX(val);
    ctx.fillText(val.toFixed(1), xPos, gy + gh + 14);
  }
  
  // Y-axis labels
  ctx.textAlign = 'right';
  for (let i = 0; i <= 5; i++) {
    const val = yMin + (i / 5) * (yMax - yMin);
    const yPos = scaleY(val);
    ctx.fillText(val.toFixed(1), gx - 5, yPos + 3);
  }
  
  // Draw title
  const titleSize = Math.max(10, Math.min(14, width / 30));
  ctx.fillStyle = '#1e293b';
  ctx.font = `bold ${titleSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(title || 'Graph', x + width / 2, y + 20);
  
  // Draw functions
  const colors = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6'];
  
  // Fallback: extract function from title if functions array is empty
  let funcsToPlot = (functions || []).map(f => {
    // Strip HTML tags and normalize
    return f.replace(/<[^>]*>/g, '')  // Remove HTML tags
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
      .replace(/−/g, '-')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁴/g, '^4')
      .replace(/π/g, 'pi');
  });
  
  if (funcsToPlot.length === 0 && title) {
    // Also strip HTML from title
    const cleanTitle = title.replace(/<[^>]*>/g, '');
    const titleMatch = cleanTitle.match(/[fy]\s*\([x]\)\s*=\s*(.+)$/i) || 
                      cleanTitle.match(/graph\s+of\s+(.+)$/i) ||
                      cleanTitle.match(/=\s*(.+)$/);
    if (titleMatch) {
      let extractedFunc = titleMatch[1].trim()
        .replace(/−/g, '-')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/⁴/g, '^4')
        .replace(/π/g, 'pi');
      funcsToPlot = [extractedFunc];
    }
  }
  
  console.log('Functions to plot:', funcsToPlot);
  
  if (funcsToPlot && funcsToPlot.length > 0) {
    // Clip to graph area
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx, gy, gw, gh);
    ctx.clip();
    
    funcsToPlot.forEach((funcStr, idx) => {
      const color = colors[idx % colors.length];
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      ctx.beginPath();
      let started = false;
      const numPoints = 200;
      
      for (let i = 0; i <= numPoints; i++) {
        const xVal = xMin + (i / numPoints) * (xMax - xMin);
        try {
          const yVal = evaluateFunction(funcStr, xVal);
          if (isFinite(yVal)) {
            const px = scaleX(xVal);
            const py = scaleY(yVal);
            
            if (!started) {
              ctx.moveTo(px, py);
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
          } else {
            started = false;
          }
        } catch (e) {
          started = false;
        }
      }
      ctx.stroke();
    });
    
    ctx.restore();
  }
  
  // Draw resize handles and delete button if selected
  if (isSelected) {
    const handleSize = 8;
    ctx.fillStyle = '#3b82f6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    
    const handles = [
      { x: x, y: y },
      { x: x + width, y: y },
      { x: x, y: y + height },
      { x: x + width, y: y + height }
    ];
    
    handles.forEach(h => {
      ctx.beginPath();
      ctx.arc(h.x, h.y, handleSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    
    // Draw delete button (top-right, outside the graph)
    const btnSize = 22;
    const btnX = x + width - btnSize / 2 + 5;
    const btnY = y - btnSize / 2 - 5;
    
    // Button background
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(btnX, btnY, btnSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // X icon
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const iconSize = 6;
    ctx.beginPath();
    ctx.moveTo(btnX - iconSize, btnY - iconSize);
    ctx.lineTo(btnX + iconSize, btnY + iconSize);
    ctx.moveTo(btnX + iconSize, btnY - iconSize);
    ctx.lineTo(btnX - iconSize, btnY + iconSize);
    ctx.stroke();
  }
  
  ctx.restore();
}

// Redraw canvas with all graph objects
// Redraw graph overlay canvas
function redrawCanvasWithGraphs() {
  if (!state.graphCtx) return;
  
  // Clear graph canvas
  state.graphCtx.save();
  state.graphCtx.setTransform(1, 0, 0, 1, 0, 0);
  state.graphCtx.clearRect(0, 0, state.graphCanvas.width, state.graphCanvas.height);
  state.graphCtx.restore();
  
  // Draw all image objects first (below graphs)
  drawAllImageObjects();
  
  // Draw all graphs on top
  drawAllGraphObjects();
}

// These functions are no longer needed but kept for compatibility
function saveBaseCanvasImage() {}
function clearBaseCanvasImage() {}

function drawAllGraphObjects() {
  state.graphObjects.forEach(graph => {
    drawGraphObject(graph, state.selectedGraph?.id === graph.id);
  });
}

// Check if point is inside a graph
function getGraphAtPoint(x, y) {
  // Check in reverse order (top-most first)
  for (let i = state.graphObjects.length - 1; i >= 0; i--) {
    const g = state.graphObjects[i];
    if (x >= g.x && x <= g.x + g.width && y >= g.y && y <= g.y + g.height) {
      return g;
    }
  }
  return null;
}

// Check if point is on a resize handle
function getResizeHandle(graph, x, y) {
  if (!graph) return null;
  
  const handleSize = 12;
  const handles = [
    { name: 'nw', x: graph.x, y: graph.y },
    { name: 'ne', x: graph.x + graph.width, y: graph.y },
    { name: 'sw', x: graph.x, y: graph.y + graph.height },
    { name: 'se', x: graph.x + graph.width, y: graph.y + graph.height }
  ];
  
  for (const h of handles) {
    if (Math.abs(x - h.x) <= handleSize && Math.abs(y - h.y) <= handleSize) {
      return h.name;
    }
  }
  return null;
}

// Handle graph interactions from main canvas (lasso tool)
function handleGraphMouseDown(e) {
  if (state.currentTool !== 'lasso' && state.currentTool !== 'select') return false;
  if (state.graphObjects.length === 0) return false;
  
  const pos = getCanvasPosition(e);
  
  // Check for delete button click first
  if (state.selectedGraph) {
    const g = state.selectedGraph;
    const btnSize = 22;
    const btnX = g.x + g.width - btnSize / 2 + 5;
    const btnY = g.y - btnSize / 2 - 5;
    const dist = Math.sqrt((pos.x - btnX) ** 2 + (pos.y - btnY) ** 2);
    
    if (dist <= btnSize / 2 + 5) {
      // Clicked delete button
      deleteSelectedGraph();
      return true;
    }
  }
  
  // Check for resize handle
  if (state.selectedGraph) {
    const handle = getResizeHandle(state.selectedGraph, pos.x, pos.y);
    if (handle) {
      state.isResizingGraph = true;
      state.resizeHandle = handle;
      state.graphDragOffset = { x: pos.x, y: pos.y };
      return true;
    }
  }
  
  // Check for graph selection/drag
  const graph = getGraphAtPoint(pos.x, pos.y);
  if (graph) {
    state.selectedGraph = graph;
    state.isDraggingGraph = true;
    state.graphDragOffset = { x: pos.x - graph.x, y: pos.y - graph.y };
    redrawCanvasWithGraphs();
    return true;
  }
  
  // Clicked outside graphs - deselect
  if (state.selectedGraph) {
    state.selectedGraph = null;
    redrawCanvasWithGraphs();
  }
  
  return false;
}

function handleGraphMouseMove(e) {
  const pos = getCanvasPosition(e);
  
  if (state.isResizingGraph && state.selectedGraph) {
    const graph = state.selectedGraph;
    const minSize = 150;
    
    switch (state.resizeHandle) {
      case 'se':
        graph.width = Math.max(minSize, pos.x - graph.x);
        graph.height = Math.max(minSize, pos.y - graph.y);
        break;
      case 'sw':
        const newWidthSW = graph.x + graph.width - pos.x;
        if (newWidthSW >= minSize) {
          graph.x = pos.x;
          graph.width = newWidthSW;
        }
        graph.height = Math.max(minSize, pos.y - graph.y);
        break;
      case 'ne':
        graph.width = Math.max(minSize, pos.x - graph.x);
        const newHeightNE = graph.y + graph.height - pos.y;
        if (newHeightNE >= minSize) {
          graph.y = pos.y;
          graph.height = newHeightNE;
        }
        break;
      case 'nw':
        const newWidthNW = graph.x + graph.width - pos.x;
        const newHeightNW = graph.y + graph.height - pos.y;
        if (newWidthNW >= minSize) {
          graph.x = pos.x;
          graph.width = newWidthNW;
        }
        if (newHeightNW >= minSize) {
          graph.y = pos.y;
          graph.height = newHeightNW;
        }
        break;
    }
    
    redrawCanvasWithGraphs();
    return true;
  }
  
  if (state.isDraggingGraph && state.selectedGraph) {
    state.selectedGraph.x = pos.x - state.graphDragOffset.x;
    state.selectedGraph.y = pos.y - state.graphDragOffset.y;
    redrawCanvasWithGraphs();
    return true;
  }
  
  // Update cursor for resize handles
  if (state.selectedGraph && (state.currentTool === 'lasso' || state.currentTool === 'select')) {
    const handle = getResizeHandle(state.selectedGraph, pos.x, pos.y);
    const canvas = state.canvas;
    if (handle) {
      canvas.style.cursor = handle + '-resize';
    } else if (getGraphAtPoint(pos.x, pos.y)) {
      canvas.style.cursor = 'move';
    } else {
      canvas.style.cursor = 'crosshair';
    }
  }
  
  return false;
}

function handleGraphMouseUp() {
  if (state.isResizingGraph || state.isDraggingGraph) {
    state.isResizingGraph = false;
    state.isDraggingGraph = false;
    state.resizeHandle = null;
    clearBaseCanvasImage();
    return true;
  }
  return false;
}

// Delete selected graph
function deleteSelectedGraph() {
  if (!state.selectedGraph) return;
  
  const idx = state.graphObjects.findIndex(g => g.id === state.selectedGraph.id);
  if (idx !== -1) {
    state.graphObjects.splice(idx, 1);
    state.selectedGraph = null;
    redrawCanvasWithGraphs();
    showToast('Graph deleted');
  }
}

// Flatten graphs onto canvas (for saving)
function flattenGraphsToCanvas() {
  // Deselect to remove selection handles
  const wasSelected = state.selectedGraph;
  state.selectedGraph = null;
  
  // Draw all graphs without selection
  state.graphObjects.forEach(graph => {
    drawGraphObject(graph, false);
  });
  
  // Clear graph objects after flattening
  state.graphObjects = [];
  
  // Restore selection state (but graph is now flattened)
  if (wasSelected) {
    showToast('Graph flattened to canvas');
  }
}

// Get canvas data including graphs and images
function getCanvasDataWithGraphs() {
  // Use the merged canvas helper which combines main + overlay
  return getMergedCanvasData();
}

// Make the function globally accessible
window.addGraphToPage = addGraphToPage;

function evaluateFunction(funcStr, x) {
  // Clean up the function string - remove f(x) = or y = prefix
  let expr = funcStr.replace(/^[a-z]\s*\([a-z]\)\s*=\s*/i, '').replace(/^y\s*=\s*/i, '');
  
  // Normalize Unicode characters FIRST
  expr = expr
    .replace(/−/g, '-')              // Unicode minus → regular minus
    .replace(/×/g, '*')              // Unicode multiply
    .replace(/÷/g, '/')              // Unicode divide
    .replace(/⁰/g, '^0')
    .replace(/¹/g, '^1')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/⁵/g, '^5')
    .replace(/⁶/g, '^6')
    .replace(/⁷/g, '^7')
    .replace(/⁸/g, '^8')
    .replace(/⁹/g, '^9')
    .replace(/π/g, 'pi')             // Unicode pi
    .replace(/√/g, 'sqrt');          // Unicode sqrt
  
  // Convert ^ to ** for powers
  expr = expr.replace(/\^/g, '**');
  
  // Handle implicit multiplication BEFORE replacing function names
  // This way "2sin(x)" becomes "2*sin(x)" before "sin" becomes "Math.sin"
  expr = expr
    .replace(/(\d)([a-zA-Z])/g, '$1*$2')   // 2x -> 2*x, 2sin -> 2*sin
    .replace(/\)(\d)/g, ')*$1')            // )2 -> )*2
    .replace(/(\d)\(/g, '$1*(')            // 2( -> 2*(
    .replace(/\)\(/g, ')*(');              // )( -> )*(
  
  // Now replace mathematical functions (order matters - longer names first)
  expr = expr
    .replace(/asin/gi, 'Math.asin')
    .replace(/acos/gi, 'Math.acos')
    .replace(/atan2/gi, 'Math.atan2')
    .replace(/atan/gi, 'Math.atan')
    .replace(/sinh/gi, 'Math.sinh')
    .replace(/cosh/gi, 'Math.cosh')
    .replace(/tanh/gi, 'Math.tanh')
    .replace(/sin/gi, 'Math.sin')
    .replace(/cos/gi, 'Math.cos')
    .replace(/tan/gi, 'Math.tan')
    .replace(/sqrt/gi, 'Math.sqrt')
    .replace(/cbrt/gi, 'Math.cbrt')
    .replace(/abs/gi, 'Math.abs')
    .replace(/ceil/gi, 'Math.ceil')
    .replace(/floor/gi, 'Math.floor')
    .replace(/round/gi, 'Math.round')
    .replace(/log10/gi, 'Math.log10')
    .replace(/log2/gi, 'Math.log2')
    .replace(/log/gi, 'Math.log')
    .replace(/ln/gi, 'Math.log')
    .replace(/exp/gi, 'Math.exp')
    .replace(/sign/gi, 'Math.sign')
    .replace(/pi/gi, 'Math.PI')
    .replace(/\be\b(?![xp])/g, 'Math.E');  // e as Euler's number
  
  // Handle remaining implicit multiplication (for cases like "x*sin(x)")
  // But be careful not to break Math.sin - only match single letters followed by (
  expr = expr.replace(/\)([a-zA-Z])/g, ')*$1');   // )x -> )*x
  expr = expr.replace(/([a-zA-Z])(\d)/g, '$1*$2'); // x2 -> x*2
  // Only add * before ( if it's a single variable, not a function call
  expr = expr.replace(/\b([a-zA-Z])\(/g, (match, letter) => {
    // Don't add * if this is part of Math.something
    return letter + '*(';
  });
  // Fix any accidental Math.*sin( patterns
  expr = expr.replace(/Math\.\*([a-z]+)/gi, 'Math.$1');
  
  // Evaluate (using Function to avoid eval)
  try {
    const func = new Function('x', `return ${expr}`);
    return func(x);
  } catch (e) {
    console.error('Function parse error:', funcStr, '->', expr, e);
    throw new Error(`Invalid function: ${funcStr}`);
  }
}

function formatTables(text) {
  // Match markdown tables
  const tableRegex = /^\|(.+)\|\n\|[-:\| ]+\|\n((?:\|.+\|\n?)+)/gm;
  
  return text.replace(tableRegex, (match, header, body) => {
    // Parse header
    const headers = header.split('|').map(h => h.trim()).filter(h => h);
    
    // Parse body rows
    const rows = body.trim().split('\n').map(row => {
      return row.split('|').map(cell => cell.trim()).filter(cell => cell);
    });
    
    // Build HTML table
    let html = '<table><thead><tr>';
    headers.forEach(h => {
      html += `<th>${h}</th>`;
    });
    html += '</tr></thead><tbody>';
    
    rows.forEach(row => {
      html += '<tr>';
      row.forEach(cell => {
        html += `<td>${cell}</td>`;
      });
      html += '</tr>';
    });
    
    html += '</tbody></table>';
    return html;
  });
}

function showTypingIndicator() {
  const messagesContainer = document.getElementById('aiMessages');
  const id = 'typing-' + Date.now();
  
  const typingEl = document.createElement('div');
  typingEl.className = 'ai-message assistant';
  typingEl.id = id;
  typingEl.innerHTML = `
    <div class="typing-indicator">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;
  
  messagesContainer.appendChild(typingEl);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
  
  return id;
}

function removeTypingIndicator(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function detectContentType(message) {
  if (/\d+\s*[\+\-\*\/\^]\s*\d+|equation|solve|derivative|integral|factor|x\s*=|y\s*=/i.test(message)) {
    return 'math';
  }
  if (/note|summary|outline|explain/i.test(message)) {
    return 'notes';
  }
  return 'general';
}

// ========================================
// Settings
// ========================================

function initSettings() {
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const closeSettings = document.getElementById('closeSettings');
  
  if (!settingsBtn || !settingsModal || !closeSettings) {
    console.warn('Settings elements not found');
    return;
  }
  
  // Open settings
  settingsBtn.addEventListener('click', () => {
    settingsModal.classList.add('visible');
  });
  
  // Close settings
  closeSettings.addEventListener('click', () => {
    settingsModal.classList.remove('visible');
  });
  
  // Close on backdrop click
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
      settingsModal.classList.remove('visible');
    }
  });
  
  // Theme switcher
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.theme);
    });
  });
  
  // Load saved settings
  loadSettings();
}

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  
  // Update button states
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === theme);
  });
  
  // Keep pen black - paper stays white in both modes
  // No need to change the color button
  
  saveSettings();
}

function setPaperStyle(style) {
  state.paperStyle = style;
  document.documentElement.setAttribute('data-paper', style);
  
  // Update button states
  document.querySelectorAll('.paper-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.paper === style);
  });
  
  saveSettings();
}

function saveSettings() {
  const settings = {
    theme: state.theme,
    paperStyle: state.paperStyle
  };
  localStorage.setItem('autonote_settings', JSON.stringify(settings));
}

function loadSettings() {
  try {
    const saved = localStorage.getItem('autonote_settings');
    if (saved) {
      const settings = JSON.parse(saved);
      if (settings.theme) setTheme(settings.theme);
      if (settings.paperStyle) setPaperStyle(settings.paperStyle);
    }
  } catch (e) {
    console.warn('Could not load settings:', e);
  }
}

// ========================================
// Local Storage
// ========================================

async function saveToStorage() {
  // Save current notebook if in editor mode
  if (state.currentNotebook && state.currentView === 'editor') {
    await saveCurrentNotebook();
  }
}

function loadFromStorage() {
  // Migration: load old data format if it exists
  try {
    const oldSaved = localStorage.getItem('autonote_data');
    if (oldSaved && state.notebooks.length === 1) {
      const data = JSON.parse(oldSaved);
      
      if (data.pages && data.pages.length > 0) {
        // Migrate old pages to the first notebook
        state.notebooks[0].pages = data.pages;
        saveGalleryData();
        localStorage.removeItem('autonote_data'); // Clean up old data
      }
    }
  } catch (e) {
    console.warn('Could not migrate old data:', e);
  }
}

// ========================================
// Utilities
// ========================================

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

// ========================================
// DESMOS CALCULATOR INTEGRATION
// ========================================

let desmosCalculator = null;
let desmosWindow = null;
let isDesmosMinimized = false;

function initDesmos() {
  desmosWindow = document.getElementById('desmosWindow');
  const titlebar = document.getElementById('desmosTitlebar');
  const minimizeBtn = document.getElementById('desmosMinimize');
  const closeBtn = document.getElementById('desmosClose');
  const minimizedBtn = document.getElementById('desmosMinimizedBtn');
  const resizeHandle = document.getElementById('desmosResize');
  
  if (!desmosWindow) return;
  
  // Initialize Desmos calculator
  const calcElement = document.getElementById('desmosCalculator');
  if (calcElement && typeof Desmos !== 'undefined') {
    desmosCalculator = Desmos.GraphingCalculator(calcElement, {
      expressions: true,
      settingsMenu: true,
      zoomButtons: true,
      expressionsTopbar: true,
      pointsOfInterest: true,
      trace: true,
      border: false,
      lockViewport: false,
      capExpressionSize: false
    });
  }
  
  // Dragging functionality
  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };
  
  titlebar.addEventListener('mousedown', (e) => {
    if (e.target.closest('.desmos-btn')) return;
    isDragging = true;
    dragOffset.x = e.clientX - desmosWindow.offsetLeft;
    dragOffset.y = e.clientY - desmosWindow.offsetTop;
    desmosWindow.style.transition = 'none';
  });
  
  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const x = Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - 100));
    const y = Math.max(0, Math.min(e.clientY - dragOffset.y, window.innerHeight - 100));
    desmosWindow.style.left = x + 'px';
    desmosWindow.style.top = y + 'px';
    desmosWindow.style.right = 'auto';
  });
  
  document.addEventListener('mouseup', () => {
    isDragging = false;
    desmosWindow.style.transition = '';
  });
  
  // Resize functionality
  let isResizing = false;
  
  resizeHandle.addEventListener('mousedown', (e) => {
    isResizing = true;
    e.preventDefault();
  });
  
  document.addEventListener('mousemove', (e) => {
    if (!isResizing) return;
    const rect = desmosWindow.getBoundingClientRect();
    const width = Math.max(350, e.clientX - rect.left);
    const height = Math.max(300, e.clientY - rect.top);
    desmosWindow.style.width = width + 'px';
    desmosWindow.style.height = height + 'px';
    if (desmosCalculator) desmosCalculator.resize();
  });
  
  document.addEventListener('mouseup', () => {
    isResizing = false;
  });
  
  // Minimize button
  minimizeBtn.addEventListener('click', () => {
    desmosWindow.classList.remove('visible');
    minimizedBtn.classList.add('visible');
    isDesmosMinimized = true;
  });
  
  // Close button
  closeBtn.addEventListener('click', () => {
    desmosWindow.classList.remove('visible');
    minimizedBtn.classList.remove('visible');
    isDesmosMinimized = false;
  });
  
  // Restore from minimized
  minimizedBtn.addEventListener('click', () => {
    desmosWindow.classList.add('visible');
    minimizedBtn.classList.remove('visible');
    isDesmosMinimized = false;
    if (desmosCalculator) desmosCalculator.resize();
  });
}

function openDesmosWithFunction(funcStr, options = {}) {
  if (!desmosCalculator || !desmosWindow) {
    console.error('Desmos not initialized');
    return;
  }
  
  // Show the window
  desmosWindow.classList.add('visible');
  document.getElementById('desmosMinimizedBtn').classList.remove('visible');
  isDesmosMinimized = false;
  
  // Clear previous expressions
  desmosCalculator.setBlank();
  
  // Clean and convert function to Desmos latex format
  let latex = funcStr
    .replace(/<[^>]*>/g, '')  // Remove HTML
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/π/g, '\\pi')
    .replace(/\*\*/g, '^')    // Convert ** back to ^
    .replace(/\^/g, '^')
    .replace(/sqrt\(/gi, '\\sqrt{')
    .replace(/sin\(/gi, '\\sin(')
    .replace(/cos\(/gi, '\\cos(')
    .replace(/tan\(/gi, '\\tan(')
    .replace(/log\(/gi, '\\log(')
    .replace(/ln\(/gi, '\\ln(')
    .replace(/abs\(/gi, '|')
    .trim();
  
  // Handle sqrt closing brace
  latex = latex.replace(/\\sqrt\{([^}]+)\)/g, '\\sqrt{$1}');
  
  // Add y= prefix if not present
  if (!latex.startsWith('y') && !latex.startsWith('f')) {
    latex = 'y=' + latex;
  } else if (latex.match(/^f\s*\([x]\)\s*=/i)) {
    latex = latex.replace(/^f\s*\([x]\)\s*=/i, 'y=');
  }
  
  // Set the expression
  desmosCalculator.setExpression({ id: 'func1', latex: latex, color: '#2563eb' });
  
  // Set viewport if provided
  if (options.xMin !== undefined) {
    desmosCalculator.setMathBounds({
      left: options.xMin,
      right: options.xMax,
      bottom: options.yMin,
      top: options.yMax
    });
  }
  
  // Resize to ensure proper rendering
  setTimeout(() => desmosCalculator.resize(), 100);
}

function openDesmosCalculator() {
  if (!desmosWindow) return;
  desmosWindow.classList.add('visible');
  document.getElementById('desmosMinimizedBtn').classList.remove('visible');
  isDesmosMinimized = false;
  if (desmosCalculator) {
    setTimeout(() => desmosCalculator.resize(), 100);
  }
}

function openDesmosFromGraph(dataStr) {
  try {
    const data = JSON.parse(dataStr.replace(/&quot;/g, '"'));
    openDesmosWithFunction(data.func, {
      xMin: data.xMin,
      xMax: data.xMax,
      yMin: data.yMin,
      yMax: data.yMax
    });
  } catch (e) {
    console.error('Error opening Desmos:', e);
    openDesmosCalculator();
  }
}

// Initialize Desmos when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  // Wait a bit for Desmos API to load
  setTimeout(initDesmos, 500);
});

