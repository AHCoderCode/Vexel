  // ========== DOM refs ==========
  function loadScriptOnce(src, isReady) {
    if (isReady()) return Promise.resolve();
    if (lazyScriptPromises.has(src)) return lazyScriptPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      let settled = false;
      let timeoutId;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        if (error) {
          script.remove();
          reject(error);
        } else {
          resolve();
        }
      };
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => finish(isReady() ? null : new Error('A required feature library did not initialize.'));
      script.onerror = () => finish(new Error('A feature library could not be downloaded.'));
      timeoutId = window.setTimeout(() => finish(new Error('A feature library request timed out.')), 7000);
      document.head.appendChild(script);
    }).catch(error => {
      lazyScriptPromises.delete(src);
      throw error;
    });
    lazyScriptPromises.set(src, promise);
    return promise;
  }

  function loadStyleOnce(href) {
    if ([...document.styleSheets].some(sheet => sheet.href === href)) return Promise.resolve();
    if (lazyStylePromises.has(href)) return lazyStylePromises.get(href);
    const promise = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      link.onerror = () => reject(new Error('A feature stylesheet could not be downloaded.'));
      document.head.appendChild(link);
    }).catch(error => {
      lazyStylePromises.delete(href);
      throw error;
    });
    lazyStylePromises.set(href, promise);
    return promise;
  }

  async function hashPin(value) {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/js-sha256/0.9.0/sha256.min.js', () => typeof window.sha256 === 'function');
    return window.sha256(value);
  }

  async function ensureSupabaseClient() {
    if (window.vexelSupabase?.auth) {
      supabaseClient = window.vexelSupabase;
      return supabaseClient;
    }

    const sdkSources = [
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0',
      'https://unpkg.com/@supabase/supabase-js@2.105.0'
    ];
    let sdkError = null;

    for (const source of sdkSources) {
      if (window.supabase?.createClient) break;
      try {
        await loadScriptOnce(source, () => Boolean(window.supabase?.createClient));
      } catch (error) {
        sdkError = error;
        console.warn('Supabase SDK source failed; trying the backup CDN:', source, error);
      }
    }

    if (!window.supabase?.createClient) {
      throw new Error('The Supabase SDK could not load from either CDN. Check your internet connection and reload. ' + (sdkError?.message || ''));
    }

    await loadScriptOnce('/supabaseClient.js?v=20261225b', () => Boolean(window.vexelSupabase?.auth));
    supabaseClient = window.vexelSupabase;

    if (!supabaseClient?.auth) {
      throw new Error('The Supabase client could not be created. Check the project URL and publishable key in supabaseClient.js.');
    }

    return supabaseClient;
  }

  async function runCloudQuery(query, timeoutMs = 1500) {
    const controller = new AbortController();
    let timer;
    try {
      const request = query.abortSignal(controller.signal);
      const deadline = new Promise((resolve, reject) => {
        timer = window.setTimeout(() => {
          controller.abort();
          const error = new Error('Cloud history request timed out.');
          error.name = 'TimeoutError';
          reject(error);
        }, timeoutMs);
      });
      return await Promise.race([Promise.resolve(request), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadMathRenderer(target) {
    try {
      await loadStyleOnce('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css');
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js', () => typeof window.katex === 'object');
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js', () => typeof window.renderMathInElement === 'function');
      if (target?.isConnected) renderMathInElement(target, { delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}], throwOnError:false });
    } catch (error) {
      console.warn('Math formatting is unavailable:', error);
    }
  }

  let supabaseClient = window.vexelSupabase || null;
  const messagesDiv = document.getElementById('messages');
  const promptInput = document.getElementById('promptInput');
  const voiceToggleBtn = document.getElementById('voiceToggleBtn');
  const voiceStatus = document.getElementById('voiceStatus');
  const voiceStatusText = document.getElementById('voiceStatusText');
  const voiceTimer = document.getElementById('voiceTimer');
  const voiceStopBtn = document.getElementById('voiceStopBtn');
  const sendBtn = document.getElementById('sendBtn');
  const imagePreviewsContainer = document.getElementById('imagePreviews');
  const imageInput = document.getElementById('imageInput');
  const pdfInput = document.getElementById('pdfInput');
  const chatListEl = document.getElementById('chatList');
  const sidebar = document.getElementById('sidebar');
  const menuToggle = document.getElementById('menuToggle');
  const mainHeader = document.getElementById('mainHeader');
  const incognitoToggle = document.getElementById('incognitoToggle');
  const lockChatBtn = document.getElementById('lockChatBtn');
  const plusMenu = document.getElementById('plusMenu');
  const plusToggle = document.getElementById('plusToggle');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const pinModal = document.getElementById('pinModal');
  const newPinInput = document.getElementById('newPinInput');
  const confirmPinBtn = document.getElementById('confirmPinBtn');
  const pinErrorEl = document.getElementById('pinError');
  const pinModalTitle = document.getElementById('pinModalTitle');
  const bulkToggleBtn = document.getElementById('bulkToggleBtn');
  const bulkDeleteModal = document.getElementById('bulkDeleteModal');
  const bulkDeleteModalText = document.getElementById('bulkDeleteModalText');
  const confirmBulkDeleteBtn = document.getElementById('confirmBulkDeleteBtn');
  const torchBtn = document.getElementById('torchBtn');
  const appLoading = document.getElementById('appLoading');
  const appShell = document.getElementById('appShell');
  const mobileBackdrop = document.getElementById('mobileBackdrop');
  const profileButton = document.getElementById('profileButton');
  const headerProfileButton = document.getElementById('headerProfileButton');
  const accountMenu = document.getElementById('accountMenu');
  const profileAvatar = document.getElementById('profileAvatar');
  const headerProfileAvatar = document.getElementById('headerProfileAvatar');
  const profileName = document.getElementById('profileName');
  const profileState = document.getElementById('profileState');
  const accountMenuName = document.getElementById('accountMenuName');
  const accountMenuEmail = document.getElementById('accountMenuEmail');
  const menuLoginLink = document.getElementById('menuLoginLink');
  const menuSignupLink = document.getElementById('menuSignupLink');
  const menuLogoutBtn = document.getElementById('menuLogoutBtn');
  const menuPasskeyBtn = document.getElementById('menuPasskeyBtn');
  const personalizeProfileBtn = document.getElementById('personalizeProfileBtn');

  let isWaiting = false;
  let selectedImages = [];
  let allChats = [];
  let activeChatId = null;
  let chatHistory = [];
  let lastUserPrompt = null;
  let lastUserParts = null;
  let lastTurnCommitted = false;
  let pendingDeleteChatId = null;
  let isIncognito = false;
  let recognition = null;
  let isRecording = false;
  let voiceStartPending = false;
  let voiceTimerHandle = null;
  let voiceHideHandle = null;
  let voiceStartedAt = 0;
  let voiceBaseText = '';
  let voiceFinalTranscript = '';
  let voiceErrorMessage = '';
  let currentCropIndex = null;
  let cropper = null;
  let cameraStream = null;
  let unlockedChats = new Set();
  let pendingLockChatId = null;
  let pendingLockReason = '';
  let isBulkMode = false;
  let selectedChats = new Set();
  let scrollBottomBtn = null;
  let currentUser = null;
  let currentSession = null;
  let appInitialized = false;
  let dbReady = true;
  let initToken = 0;
  let activeChatLoadToken = 0;
  const lazyScriptPromises = new Map();
  const lazyStylePromises = new Map();
  const saveQueues = new Map();

  const userKey = (suffix) => currentUser ? `vexel:${currentUser.id}:${suffix}` : null;
  const activeChatStorageKey = () => userKey('activeChat');
  const draftStorageKey = (chatId) => currentUser && chatId ? `vexel:${currentUser.id}:draft:${chatId}` : null;
  const feedbackStorageKey = () => userKey('feedback');

  async function initializeApp(session) {
    const token = ++initToken;
    currentSession = session || null;
    currentUser = session?.user || null;
    appShell.setAttribute('aria-hidden', 'false');
    updateAuthUI();

    if (!currentUser) {
      allChats = [];
      activeChatId = null;
      chatHistory = [];
      renderEmptyState(true);
      renderChatList();
      updateLockButtonState();
      updateResponsiveLayout();
      appInitialized = true;
      appLoading.hidden = true;
      return;
    }

    try {
      await loadAllChats();
      if (token !== initToken) return;
      const storedId = localStorage.getItem(activeChatStorageKey());
      activeChatId = storedId && allChats.some(c => c.id === storedId)
        ? storedId
        : (allChats[0]?.id || null);

      if (activeChatId) {
        localStorage.setItem(activeChatStorageKey(), activeChatId);
        chatHistory = [];
        void loadActiveChat();
      } else {
        chatHistory = [];
        renderEmptyState(false);
      }

      renderChatList();
      updateLockButtonState();
      if (activeChatId) loadDraft(activeChatId);
      updateResponsiveLayout();
      headerSubtitle.textContent = 'AI assistant';
    } catch (error) {
      if (token !== initToken) return;
      console.warn('Cloud history is temporarily unavailable:', error);
      allChats = [];
      activeChatId = null;
      chatHistory = [];
      renderEmptyState(false);
      renderChatList();
      updateLockButtonState();
      headerSubtitle.textContent = 'History reconnecting';
      showCloudNotice('Your workspace is ready. Cloud chat history is reconnecting.');
    } finally {
      if (token === initToken) {
        appInitialized = true;
        appLoading.hidden = true;
        updateResponsiveLayout();
      }
    }
  }

  window.addEventListener('DOMContentLoaded', async () => {
    scrollBottomBtn = document.createElement('button');
    scrollBottomBtn.className = 'scroll-bottom-btn';
    scrollBottomBtn.type = 'button';
    scrollBottomBtn.setAttribute('aria-label', 'Scroll to latest message');
    scrollBottomBtn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m0 0 5-5m-5 5-5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    scrollBottomBtn.onclick = () => messagesDiv.scrollTo({top:messagesDiv.scrollHeight, behavior:'smooth'});
    messagesDiv.appendChild(scrollBottomBtn);
    messagesDiv.addEventListener('scroll', () => {
      const atBottom = messagesDiv.scrollHeight - messagesDiv.scrollTop - messagesDiv.clientHeight < 60;
      scrollBottomBtn.classList.toggle('visible', !atBottom);
    }, { passive: true });

    document.getElementById('confirmDeleteBtn').addEventListener('click', executeDelete);
    confirmBulkDeleteBtn.addEventListener('click', executeBulkDelete);

    confirmPinBtn.addEventListener('click', handlePinConfirmation);
    newPinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handlePinConfirmation(); });

    promptInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    });
    promptInput.addEventListener('input', function() {
      this.style.height = '44px';
      this.style.height = Math.min(this.scrollHeight, 180) + 'px';
      if (!isIncognito && activeChatId) saveDraft(activeChatId);
    });

    setupVoiceRecognition();
    voiceToggleBtn?.addEventListener('click', startVoiceInput);
    voiceStopBtn?.addEventListener('click', stopVoiceInput);

    messagesDiv.addEventListener('click', (e) => {
      const image = e.target.closest('.chat-img');
      if (image) { lightboxImg.src = image.src; lightbox.hidden = false; }
    });

    mobileBackdrop.addEventListener('click', () => toggleSidebar(false));
    lightbox.addEventListener('click', () => { lightbox.hidden = true; lightboxImg.src = ''; });

    window.addEventListener('resize', updateResponsiveLayout);
    document.addEventListener('click', handleGlobalPointerDown);
    document.addEventListener('keydown', handleGlobalKeydown);

    appShell.setAttribute('aria-hidden', 'false');
    appLoading.hidden = true;
    appInitialized = true;
    renderEmptyState(true);
    updateAuthUI();

    let initialSessionApplied = false;
    const applyInitialSession = (session) => {
      if (initialSessionApplied) return;
      initialSessionApplied = true;
      void initializeApp(session || null);
    };

    void (async () => {
      try {
        await ensureSupabaseClient();
      supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (event === 'TOKEN_REFRESHED') {
          currentSession = session;
          return;
        }
        if (event === 'INITIAL_SESSION') {
          applyInitialSession(session);
          return;
        }
        if (event === 'SIGNED_IN') {
          initialSessionApplied = true;
          void initializeApp(session);
          return;
        }
        if (event === 'SIGNED_OUT') {
          initToken++;
          activeChatLoadToken++;
          currentUser = null;
          currentSession = null;
          allChats = [];
          activeChatId = null;
          chatHistory = [];
          selectedChats.clear();
          unlockedChats.clear();
          isBulkMode = false;
          isIncognito = false;
          renderChatList();
          updateAuthUI();
          renderEmptyState(true);
        } else if (event === 'USER_UPDATED') {
          currentUser = session?.user || currentUser;
          updateAuthUI();
        }
      });
        const sessionRequest = supabaseClient.auth.getSession().then(({ data, error }) => {
          if (error) throw error;
          return data?.session || null;
        });
        const sessionResult = await Promise.race([
          sessionRequest.then(session => ({ session, timedOut:false })),
          new Promise(resolve => window.setTimeout(() => resolve({ timedOut:true }), 650))
        ]);
        if (sessionResult.timedOut) {
          sessionRequest.then(applyInitialSession).catch(error => {
            console.warn('Session restore failed:', error);
            applyInitialSession(null);
          });
        } else {
          applyInitialSession(sessionResult.session);
        }
      } catch (error) {
        console.warn('Cloud services are unavailable; keeping the local workspace available:', error);
        showCloudNotice('Cloud sync is reconnecting. Your workspace is still available.');
      }
    })();


  });

  function handleGlobalPointerDown(event) {
    if (!accountMenu.hidden && !accountMenu.contains(event.target) && !profileButton.contains(event.target) && !headerProfileButton.contains(event.target)) closeAccountMenu();
    const context = document.getElementById('chatContextMenu');
    if (context && !context.contains(event.target)) closeChatContextMenu();
  }
  function handleGlobalKeydown(event) {
    if (event.key !== 'Escape') return;
    if (!lightbox.hidden) { lightbox.hidden = true; lightboxImg.src = ''; return; }
    const openModal = document.querySelector('.modal-overlay.active');
    if (openModal?.id === 'cameraModal') { closeCamera(); return; }
    if (openModal?.id === 'cropModal') { cancelCrop(); return; }
    if (openModal?.id === 'pinModal') { closePinModal(); return; }
    if (openModal?.id === 'deleteModal') { closeDeleteModal(); return; }
    if (openModal?.id === 'bulkDeleteModal') { closeBulkDeleteModal(); return; }
    if (!plusMenu.classList.contains('active') && accountMenu.hidden) return;
    togglePlusMenu(false);
    closeAccountMenu();
    closeChatContextMenu();
    if (window.innerWidth <= 768) toggleSidebar(false);
  }

  function toggleNewPinVisibility() {
    const input = document.getElementById('newPinInput');
    const btn = document.getElementById('toggleNewPinBtn');
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    btn.textContent = visible ? '◉' : '◎';
    btn.setAttribute('aria-label', visible ? 'Show PIN' : 'Hide PIN');
  }
  function toggleLockPinVisibility(btn) {
    const input = btn.previousElementSibling;
    if (!input) return;
    const visible = input.type === 'text';
    input.type = visible ? 'password' : 'text';
    btn.textContent = visible ? '◉' : '◎';
    btn.setAttribute('aria-label', visible ? 'Show PIN' : 'Hide PIN');
  }
  function togglePlusMenu(forceState = null) {
    const active = forceState === null ? !plusMenu.classList.contains('active') : forceState;
    plusMenu.classList.toggle('active', active);
    plusToggle.setAttribute('aria-expanded', String(active));
  }

  function updateResponsiveLayout() {
    const mobile = window.innerWidth <= 768;
    if (!mobile) {
      sidebar.classList.remove('hidden', 'open');
      mobileBackdrop.classList.remove('active');
      menuToggle.setAttribute('aria-label', 'Open sidebar');
    } else {
      if (sidebar.classList.contains('open')) mobileBackdrop.classList.add('active');
      else mobileBackdrop.classList.remove('active');
    }
  }
  function handleResponsiveSidebar() { updateResponsiveLayout(); }
  function updateToggleButtonVisibility() { updateResponsiveLayout(); }
  function toggleSidebar(forceState = null) {
    const mobile = window.innerWidth <= 768;
    if (!mobile) {
      sidebar.classList.remove('hidden');
      return;
    }
    const shouldOpen = forceState === null ? !sidebar.classList.contains('open') : forceState;
    sidebar.classList.toggle('open', shouldOpen);
    mobileBackdrop.classList.toggle('active', shouldOpen);
  }

  function getChatById(chatId) { return allChats.find(chat => chat.id === chatId) || null; }
  function mapDbChat(row) {
    return {
      id: row.id,
      title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'New Chat',
      createdAt: row.created_at ? Date.parse(row.created_at) || Date.now() : Date.now(),
      updatedAt: row.updated_at ? Date.parse(row.updated_at) || Date.now() : Date.now(),
      messages: Array.isArray(row.messages) ? row.messages : [],
      messagesLoaded: Array.isArray(row.messages),
      lockHash: row.lock_hash || null
    };
  }
  function mapChatForDb(chat) {
    return {
      id: chat.id,
      user_id: currentUser.id,
      title: chat.title || 'New Chat',
      messages: Array.isArray(chat.messages) ? chat.messages : [],
      lock_hash: chat.lockHash || null
    };
  }
  async function loadAllChats() {
    if (!currentUser) { allChats = []; return; }
    const { data, error } = await runCloudQuery(
      supabaseClient.from('vexel_chats')
        .select('id,title,lock_hash,created_at,updated_at')
        .eq('user_id', currentUser.id)
        .order('updated_at', { ascending:false }),
      1400
    );
    if (error) {
      console.error('Chat history load error:', error);
      throw error;
    }
    allChats = (data || []).map(mapDbChat);
  }
  function queueCloudSave(chatId) {
    const currentChat = getChatById(chatId);
    if (!currentUser || !chatId || !currentChat?.messagesLoaded || isIncognito || !dbReady) return Promise.resolve();
    const previous = saveQueues.get(chatId) || Promise.resolve();
    const next = previous.catch(() => {}).then(async () => {
      const chat = getChatById(chatId);
      if (!chat) return;
      const snapshot = mapChatForDb({ ...chat, messages: typeof structuredClone === 'function' ? structuredClone(chat.messages) : JSON.parse(JSON.stringify(chat.messages)) });
      const { error } = await runCloudQuery(
        supabaseClient.from('vexel_chats').upsert(snapshot, { onConflict:'id' }),
        1800
      );
      if (error) throw error;
    });
    saveQueues.set(chatId, next.finally(() => { if (saveQueues.get(chatId) === next) saveQueues.delete(chatId); }));
    return next;
  }
  async function saveAllChats() {
    if (!currentUser || isIncognito || !dbReady) return;
    const jobs = allChats.map(chat => queueCloudSave(chat.id));
    const results = await Promise.allSettled(jobs);
    const failed = results.find(result => result.status === 'rejected');
    if (failed) console.error('Cloud chat save error:', failed.reason);
  }
  async function deleteCloudChat(chatId) {
    if (!currentUser || !chatId || !dbReady) return;
    const { error } = await supabaseClient.from('vexel_chats').delete().eq('id', chatId).eq('user_id', currentUser.id);
    if (error) throw error;
  }
  function isChatLocked(chatId) {
    const chat = getChatById(chatId);
    return Boolean(chat?.lockHash && !unlockedChats.has(chatId));
  }
  function buildEmptyStateMarkup(guest = false) {
    return `<div class="empty-card">
      <div class="hero-layout">
        <div class="hero-copy">
          <div class="hero-kicker"><span></span> A NEW KIND OF AI WORKSPACE</div>
          <h2>${guest ? 'Meet your new space for bigger ideas.' : 'Make room for your next big idea.'}</h2>
          <p>${guest ? 'Think clearly, create boldly, and turn your questions into momentum.' : 'One conversation can become a plan, a product, a breakthrough, or a better way forward.'}</p>
          <div class="hero-capabilities"><span><i>✳</i> THINK</span><span><i>⌘</i> BUILD</span><span><i>✧</i> CREATE</span></div>
        </div>
        <div class="hero-visual" aria-hidden="true">
          <div class="hero-halo halo-one"></div><div class="hero-halo halo-two"></div>
          <div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div><div class="hero-orbit orbit-three"></div>
          <div class="hero-core"><div class="hero-core-shine"></div><span>V</span></div>
          <div class="hero-spark spark-one"></div><div class="hero-spark spark-two"></div><div class="hero-spark spark-three"></div>
        </div>
      </div>
      <div class="starter-heading"><span>START WITH A SPARK</span><span>CHOOSE A DIRECTION <i>↘</i></span></div>
      <div class="starter-grid">
        <button type="button" class="starter-card" onclick="useStarterPrompt('Explain a complex topic in simple terms')"><span class="starter-icon">✳</span><span><strong>Understand anything</strong><small>Make the complex feel simple</small></span><b>↗</b></button>
        <button type="button" class="starter-card" onclick="useStarterPrompt('Help me write something clear and compelling')"><span class="starter-icon">✎</span><span><strong>Write something brilliant</strong><small>Find the words and the flow</small></span><b>↗</b></button>
        <button type="button" class="starter-card" onclick="useStarterPrompt('Help me debug and improve my code')"><span class="starter-icon">⌘</span><span><strong>Build with confidence</strong><small>Debug, design, and ship</small></span><b>↗</b></button>
        <button type="button" class="starter-card" onclick="useStarterPrompt('Brainstorm original ideas for a project')"><span class="starter-icon">✧</span><span><strong>Explore what is possible</strong><small>Turn a blank page into a plan</small></span><b>↗</b></button>
      </div>
    </div>`;
  }

  function renderEmptyState(guest = false) {
    messagesDiv.innerHTML = '';
    const column = document.createElement('div');
    column.className = 'message-column';
    const state = document.createElement('div');
    state.className = 'empty-state';
    state.innerHTML = buildEmptyStateMarkup(guest);
    column.appendChild(state);
    messagesDiv.appendChild(column);
    if (scrollBottomBtn) messagesDiv.appendChild(scrollBottomBtn);
    messagesDiv.scrollTop = 0;
  }
  function useStarterPrompt(value) {
    promptInput.value = value;
    promptInput.dispatchEvent(new Event('input', { bubbles:true }));
    promptInput.focus();
  }

  function showCloudNotice(message) {
    let notice = document.getElementById('cloudNotice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'cloudNotice';
      notice.className = 'cloud-notice';
      notice.setAttribute('role', 'status');
      document.getElementById('mainHeader')?.insertAdjacentElement('afterend', notice);
    }
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(showCloudNotice.timeout);
    showCloudNotice.timeout = window.setTimeout(() => { notice.hidden = true; }, 6500);
  }

  function renderSystemError(message) {
    messagesDiv.innerHTML = '';
    const column = document.createElement('div');
    column.className = 'message-column';
    const state = document.createElement('div'); state.className = 'empty-state';
    state.innerHTML = `<div class="empty-card"><div class="empty-mark">!</div><h2>Vexel needs attention</h2><p>${escapeHtml(message)}</p></div>`;
    column.appendChild(state); messagesDiv.appendChild(column); if (scrollBottomBtn) messagesDiv.appendChild(scrollBottomBtn);
  }
  async function loadChatMessages(chatId) {
    const chat = getChatById(chatId);
    if (!chat || chat.messagesLoaded || !currentUser || !dbReady) return;
    const { data, error } = await runCloudQuery(
      supabaseClient.from('vexel_chats')
        .select('messages')
        .eq('id', chatId)
        .eq('user_id', currentUser.id)
        .maybeSingle(),
      1500
    );
    if (error) throw error;
    chat.messages = Array.isArray(data?.messages) ? data.messages : [];
    chat.messagesLoaded = true;
  }

  async function loadActiveChat() {
    const token = ++activeChatLoadToken;
    if (isIncognito) { chatHistory = []; renderAllMessages(); removeLockOverlay(); return; }
    const chatId = activeChatId;
    const chat = getChatById(chatId);
    if (!chat) { renderEmptyState(Boolean(!currentUser)); updateLockButtonState(); return; }
    if (isChatLocked(chatId)) {
      chatHistory = [];
      showLockOverlay();
      updateLockButtonState();
      loadDraft(chatId);
      return;
    }
    if (!chat.messagesLoaded && currentUser && dbReady) {
      messagesDiv.innerHTML = '<div class="message-column"><div class="conversation-loading"><span></span><span></span><span></span></div></div>';
      try {
        await loadChatMessages(chatId);
      } catch (error) {
        if (token !== activeChatLoadToken || activeChatId !== chatId) return;
        console.error('Conversation load error:', error);
        renderSystemError('This conversation could not be loaded. Check your connection and try again.');
        return;
      }
    }
    if (token !== activeChatLoadToken || activeChatId !== chatId) return;
    chatHistory = Array.isArray(chat.messages) ? JSON.parse(JSON.stringify(chat.messages)) : [];
    removeLockOverlay();
    renderAllMessages();
    updateLockButtonState();
    loadDraft(chatId);
  }
  async function createNewChat(switchTo = true) {
    if (isIncognito) { chatHistory = []; activeChatId = null; renderAllMessages(); clearDraftUI(); return; }

    // Create the conversation in the UI immediately. AI generation must not wait
    // for Supabase chat-history writes to finish or it can appear to hang forever.
    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const newChat = { id, title:'New Chat', createdAt:Date.now(), updatedAt:Date.now(), messages:[], lockHash:null };
    allChats.unshift(newChat);

    if (switchTo) {
      await switchToChat(id, false);
    } else {
      renderChatList();
    }

    // Guest chats and temporarily unavailable cloud history remain usable locally.
    if (!currentUser || !dbReady || !supabaseClient) return id;

    // Persist in the background. A failed initial insert is logged, but never blocks
    // sending the first message; the normal upsert save can retry after generation.
    Promise.resolve(
      supabaseClient.from('vexel_chats').insert(mapChatForDb(newChat))
    ).then(({ error }) => {
      if (error) console.error('Create chat sync error:', error);
    }).catch((error) => {
      console.error('Create chat sync error:', error);
    });

    return id;
  }
  async function switchToChat(chatId, persistFirst = true) {
    if (!getChatById(chatId)) return;
    if (isIncognito) toggleIncognito(false);
    const previousId = activeChatId;
    if (persistFirst && previousId && previousId !== chatId) {
      void saveCurrentChat(previousId).catch(error => console.warn('Background chat save failed:', error));
    }
    if (previousId && previousId !== chatId) unlockedChats.delete(previousId);
    activeChatId = chatId;
    if (currentUser) localStorage.setItem(activeChatStorageKey(), chatId);
    lastUserPrompt = null; lastUserParts = null; lastTurnCommitted = false;
    await loadActiveChat();
    renderChatList();
    if (window.innerWidth <= 768) toggleSidebar(false);
    messagesDiv.style.overflow = 'auto';
  }
  function closeChatContextMenu() { document.getElementById('chatContextMenu')?.remove(); }
  function openChatContextMenu(chatId, anchor) {
    closeChatContextMenu();
    const menu = document.createElement('div'); menu.className='context-menu'; menu.id='chatContextMenu'; menu.setAttribute('role','menu');
    const addItem = (label, action, danger=false) => { const b=document.createElement('button'); b.className=`menu-item${danger?' danger':''}`; b.type='button'; b.setAttribute('role','menuitem'); b.textContent=label; b.onclick=(e)=>{e.stopPropagation(); closeChatContextMenu(); action();}; menu.appendChild(b); };
    addItem('Rename', () => renameChat(chatId));
    addItem(isChatLocked(chatId) ? 'Unlock' : 'Lock', () => { switchToChat(chatId).then(() => toggleLockChat()); });
    addItem('Delete', () => deleteChat(chatId));
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect(); const margin=8;
    const left = Math.min(window.innerWidth - menu.offsetWidth - margin, Math.max(margin, rect.right - menu.offsetWidth));
    const top = Math.min(window.innerHeight - menu.offsetHeight - margin, Math.max(margin, rect.bottom + 4));
    menu.style.left=`${left}px`; menu.style.top=`${top}px`;
  }
  function deleteChat(chatId, event) {
    event?.stopPropagation();
    const chat = getChatById(chatId); if (!chat) return;
    if (chat.lockHash && !unlockedChats.has(chatId)) { pendingDeleteChatId=chatId; openPinModalForDelete(chatId); return; }
    pendingDeleteChatId = chatId; document.getElementById('deleteModal').classList.add('active'); document.body.classList.add('modal-open');
  }
  function openPinModalForDelete(chatId) {
    pinModalTitle.textContent='Enter PIN to delete this locked chat:';
    pendingDeleteChatId=chatId; pendingLockChatId=chatId; pendingLockReason='delete'; newPinInput.value=''; newPinInput.type='password'; document.getElementById('toggleNewPinBtn').textContent='◉'; pinErrorEl.textContent=''; pinModal.classList.add('active'); document.body.classList.add('modal-open');
  }
  function closeDeleteModal() { document.getElementById('deleteModal').classList.remove('active'); document.body.classList.remove('modal-open'); pendingDeleteChatId=null; }
  async function executeDelete() {
    const id=pendingDeleteChatId; if (!id) return;
    const wasActive=activeChatId===id;
    try {
      await deleteCloudChat(id);
      allChats=allChats.filter(c=>c.id!==id); unlockedChats.delete(id);
      const key=draftStorageKey(id); if(key) localStorage.removeItem(key);
      if (wasActive) {
        activeChatId=allChats[0]?.id||null; chatHistory=[];
        if(currentUser){ if(activeChatId) localStorage.setItem(activeChatStorageKey(),activeChatId); else localStorage.removeItem(activeChatStorageKey()); }
        if(activeChatId) await loadActiveChat(); else renderEmptyState(Boolean(!currentUser));
      }
      renderChatList();
    } catch(error) { console.error('Delete chat error:',error); alert('Vexel could not delete this chat.'); }
    finally { closeDeleteModal(); }
  }

  function toggleBulkMode() {
    isBulkMode=!isBulkMode; selectedChats.clear(); sidebar.classList.toggle('bulk-mode',isBulkMode); bulkToggleBtn.setAttribute('aria-pressed',String(isBulkMode)); renderChatList(); updateBulkDeleteButton();
  }
  function handleBulkCheck(chatId,event) {
    event.stopPropagation(); const chat=getChatById(chatId); if(!chat) return;
    if(chat.lockHash && !unlockedChats.has(chatId)){pendingLockChatId=chatId;pendingLockReason='bulk-select';openPinModalForBulk();return;}
    if(selectedChats.has(chatId)) selectedChats.delete(chatId); else selectedChats.add(chatId); renderChatList(); updateBulkDeleteButton();
  }
  function openPinModalForBulk(){pinModalTitle.textContent='Enter PIN to select this locked chat:';newPinInput.value='';newPinInput.type='password';document.getElementById('toggleNewPinBtn').textContent='◉';pinErrorEl.textContent='';pinModal.classList.add('active');document.body.classList.add('modal-open');}
  function updateBulkDeleteButton(){document.getElementById('bulkDeleteConfirm')?.remove();if(!isBulkMode||selectedChats.size===0)return;const btn=document.createElement('button');btn.id='bulkDeleteConfirm';btn.className='bulk-delete-confirm';btn.type='button';btn.textContent=`Delete selected (${selectedChats.size})`;btn.onclick=()=>{bulkDeleteModalText.textContent=`Delete ${selectedChats.size} selected chat${selectedChats.size===1?'':'s'}?`;bulkDeleteModal.classList.add('active');document.body.classList.add('modal-open');};chatListEl.appendChild(btn);}
  function closeBulkDeleteModal(){bulkDeleteModal.classList.remove('active');document.body.classList.remove('modal-open');}
  async function executeBulkDelete(){const ids=Array.from(selectedChats);if(!ids.length)return;try{const {error}=await supabaseClient.from('vexel_chats').delete().in('id',ids).eq('user_id',currentUser.id);if(error)throw error;allChats=allChats.filter(c=>!ids.includes(c.id));ids.forEach(id=>{unlockedChats.delete(id);const key=draftStorageKey(id);if(key)localStorage.removeItem(key);});if(ids.includes(activeChatId)){activeChatId=allChats[0]?.id||null;chatHistory=[];if(currentUser){if(activeChatId)localStorage.setItem(activeChatStorageKey(),activeChatId);else localStorage.removeItem(activeChatStorageKey());}if(activeChatId)await loadActiveChat();else renderEmptyState();}selectedChats.clear();renderChatList();}catch(error){console.error('Bulk delete error:',error);alert('Vexel could not delete the selected chats.');}finally{closeBulkDeleteModal();toggleBulkMode();}}
  function renderChatList(filteredChats=null){
    if(isIncognito){chatListEl.innerHTML='';return;}
    const chats=filteredChats||allChats;
    chatListEl.innerHTML='';
    if(!chats.length){
      const empty=document.createElement('div');
      empty.className='chat-list-empty';
      empty.textContent=currentUser?'No chats yet.':'Sign in to save chat history across devices.';
      empty.style.cssText='padding:18px 12px;color:var(--muted);font-size:12px;line-height:1.5;text-align:center;';
      chatListEl.appendChild(empty);
      updateBulkDeleteButton(); return;
    }
    chats.forEach(chat=>{
      const locked=isChatLocked(chat.id);
      const item=document.createElement('div');
      item.className=`chat-list-item${chat.id===activeChatId?' active':''}`;
      item.setAttribute('role','listitem');
      const title=document.createElement('span'); title.className='title'; title.textContent=chat.title; item.appendChild(title);
      if(locked){const lock=document.createElement('span'); lock.className='lock-indicator'; lock.setAttribute('aria-label','Locked chat'); lock.title='Locked chat'; item.appendChild(lock);}
      const actions=document.createElement('div'); actions.className='chat-actions';
      const cb=document.createElement('input'); cb.type='checkbox'; cb.checked=selectedChats.has(chat.id); cb.setAttribute('aria-label',`Select ${chat.title}`); cb.addEventListener('click',(e)=>handleBulkCheck(chat.id,e));
      actions.appendChild(cb); item.appendChild(actions);
      const menuBtn=document.createElement('button'); menuBtn.type='button'; menuBtn.className='chat-row-menu-btn'; menuBtn.setAttribute('aria-label',`More options for ${chat.title}`); menuBtn.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.35" fill="currentColor"/><circle cx="12" cy="12" r="1.35" fill="currentColor"/><circle cx="19" cy="12" r="1.35" fill="currentColor"/></svg>';
      menuBtn.addEventListener('click',(e)=>{e.stopPropagation();openChatContextMenu(chat.id,menuBtn);}); item.appendChild(menuBtn);
      item.addEventListener('click',()=>{if(!isBulkMode)switchToChat(chat.id);}); chatListEl.appendChild(item);
    });
    updateBulkDeleteButton();
  }
  function filterChats(){const q=document.getElementById('searchInput').value.trim().toLowerCase();renderChatList(q?allChats.filter(chat=>chat.title.toLowerCase().includes(q)):null);}
  async function renameChat(chatId,event) {
    event?.stopPropagation();
    const chat=getChatById(chatId);
    if(!chat)return;
    const newName=prompt('Enter a new name for this chat:',chat.title);
    if(newName===null)return;
    const title=newName.trim().slice(0,80);
    if(!title)return;
    const previousTitle=chat.title;
    chat.title=title;
    chat.updatedAt=Date.now();
    renderChatList();
    try {
      if(currentUser && dbReady) {
        const {error}=await supabaseClient.from('vexel_chats').update({title,updated_at:new Date(chat.updatedAt).toISOString()}).eq('id',chatId).eq('user_id',currentUser.id);
        if(error)throw error;
      }
    } catch(error) {
      chat.title=previousTitle;
      renderChatList();
      console.error('Rename error:',error);
      alert('The rename could not be saved.');
    }
  }
  function toggleIncognito(forceState=null){const newState=forceState===null?!isIncognito:forceState;if(newState===isIncognito)return;isIncognito=newState;if(isIncognito){activeChatId=null;chatHistory=[];lastUserPrompt=null;lastUserParts=null;renderAllMessages();clearDraftUI();mainHeader.classList.add('incognito');incognitoToggle.setAttribute('aria-pressed','true');renderChatList();}else{mainHeader.classList.remove('incognito');incognitoToggle.setAttribute('aria-pressed','false');const stored=currentUser?localStorage.getItem(activeChatStorageKey()):null;activeChatId=stored&&allChats.some(c=>c.id===stored)?stored:(allChats[0]?.id||null);if(activeChatId)void loadActiveChat();else renderEmptyState(Boolean(!currentUser));renderChatList();clearDraftUI();if(activeChatId)loadDraft(activeChatId);}}
  function escapeHtml(text){return String(text ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');}

  function showLockOverlay(){removeLockOverlay();messagesDiv.style.position='relative';messagesDiv.style.overflow='hidden';const overlay=document.createElement('div');overlay.className='lock-overlay';overlay.id='lockOverlay';overlay.innerHTML='<p>Locked chat</p><div class="pin-input-wrapper"><input type="password" id="lockPinInput" maxlength="4" inputmode="numeric" placeholder="Enter PIN" autocomplete="off" aria-label="Chat PIN"><button type="button" class="toggle-pin" aria-label="Show PIN">◉</button></div><button type="button" id="unlockBtn" class="menu-item" style="width:auto;background:var(--accent);color:#fff;justify-content:center;padding:8px 15px;">Unlock</button><p class="error" id="lockError"></p>';messagesDiv.appendChild(overlay);overlay.querySelector('.toggle-pin').addEventListener('click',function(){toggleLockPinVisibility(this);});overlay.querySelector('#unlockBtn').addEventListener('click',attemptUnlock);overlay.querySelector('#lockPinInput').addEventListener('keydown',e=>{if(e.key==='Enter')attemptUnlock();});setTimeout(()=>overlay.querySelector('#lockPinInput')?.focus(),0);}
  async function attemptUnlock() {
    const input=document.getElementById('lockPinInput');
    const chat=getChatById(activeChatId);
    if(!input||!chat?.lockHash)return;
    try {
      if(await hashPin(input.value.trim())===chat.lockHash) {
        try { await loadChatMessages(activeChatId); }
        catch(error) { console.error('Unlock chat load error:',error); document.getElementById('lockError').textContent='This chat could not be loaded. Check your connection and try again.'; return; }
        unlockedChats.add(activeChatId);
        removeLockOverlay();
        renderAllMessages();
        updateLockButtonState();
      } else {
        document.getElementById('lockError').textContent='Wrong PIN.';
        input.focus();
      }
    } catch(error) {
      console.error('PIN verification error:',error);
      document.getElementById('lockError').textContent='PIN verification is unavailable. Try again.';
    }
  }
  function removeLockOverlay(){document.getElementById('lockOverlay')?.remove();messagesDiv.style.overflow='auto';}
  function openPinModal(chatId,isRemove=false){pendingLockChatId=chatId;pendingLockReason=isRemove?'remove':'';pinModalTitle.textContent=isRemove?'Enter PIN to remove lock:':'Set a 4-digit PIN to lock this chat:';newPinInput.value='';newPinInput.type='password';document.getElementById('toggleNewPinBtn').textContent='◉';pinErrorEl.textContent='';pinModal.classList.add('active');document.body.classList.add('modal-open');setTimeout(()=>newPinInput.focus(),0);}
  function closePinModal(){pinModal.classList.remove('active');document.body.classList.remove('modal-open');pendingLockChatId=null;pendingLockReason='';newPinInput.value='';}
  async function handlePinConfirmation() {
    const pin=newPinInput.value.trim();
    if(!/^\d{4}$/.test(pin)){pinErrorEl.textContent='PIN must be exactly 4 digits.';return;}
    const chat=getChatById(pendingLockChatId);
    if(!chat){closePinModal();return;}
    let pinHash;
    try { pinHash=await hashPin(pin); }
    catch(error) { console.error('PIN hashing error:',error); pinErrorEl.textContent='PIN verification is unavailable. Try again.'; return; }
    if(pendingLockReason==='delete') {
      if(pinHash!==chat.lockHash){pinErrorEl.textContent='Wrong PIN.';return;}
      unlockedChats.add(chat.id);closePinModal();document.getElementById('deleteModal').classList.add('active');document.body.classList.add('modal-open');return;
    }
    if(pendingLockReason==='bulk-select') {
      if(pinHash!==chat.lockHash){pinErrorEl.textContent='Wrong PIN.';return;}
      selectedChats.add(chat.id);closePinModal();renderChatList();updateBulkDeleteButton();return;
    }
    if(chat.lockHash) {
      if(pinHash!==chat.lockHash){pinErrorEl.textContent='Wrong PIN.';return;}
      try { await loadChatMessages(chat.id); }
      catch(error) { console.error('Unlock chat load error:',error);pinErrorEl.textContent='This chat could not be loaded. Check your connection and try again.';return; }
      chat.lockHash=null;unlockedChats.delete(chat.id);
    } else {
      chat.lockHash=pinHash;unlockedChats.delete(chat.id);
    }
    chat.updatedAt=Date.now();
    try { await queueCloudSave(chat.id); }
    catch(error) { console.error('PIN save error:',error);pinErrorEl.textContent='The lock change could not be saved.';return; }
    if(chat.id===activeChatId) {
      if(chat.lockHash)showLockOverlay();
      else { removeLockOverlay();renderAllMessages(); }
    }
    closePinModal();updateLockButtonState();renderChatList();
  }
  function updateLockButtonState(){if(!lockChatBtn)return;if(!activeChatId||isIncognito||!currentUser){lockChatBtn.style.display='none';return;}lockChatBtn.style.display='grid';const chat=getChatById(activeChatId);const locked=Boolean(chat?.lockHash);lockChatBtn.title=locked?'Unlock chat':'Lock chat';lockChatBtn.setAttribute('aria-label',locked?'Unlock chat':'Lock chat');lockChatBtn.innerHTML=locked?'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 10V7a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>':'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';}
  function toggleLockChat(){if(!activeChatId||isIncognito||!currentUser)return;const chat=getChatById(activeChatId);if(chat?.lockHash)openPinModal(activeChatId,true);else openPinModal(activeChatId,false);}

  function saveDraft(chatId){const key=draftStorageKey(chatId);if(!key||isIncognito)return;const draft={prompt:promptInput.value,images:selectedImages.map(img=>({mimeType:img.mimeType,data:img.data,previewUrl:img.previewUrl}))};try{localStorage.setItem(key,JSON.stringify(draft));}catch(error){console.warn('Draft cache unavailable:',error);}}
  function loadDraft(chatId){if(!chatId||isIncognito){clearDraftUI();return;}const key=draftStorageKey(chatId);const stored=key?localStorage.getItem(key):null;if(!stored){clearDraftUI();return;}try{const draft=JSON.parse(stored);promptInput.value=draft.prompt||'';selectedImages=(draft.images||[]).slice(0,4).map(img=>({...img,id:Date.now()+Math.random()}));renderImagePreviews();promptInput.style.height='44px';promptInput.style.height=Math.min(promptInput.scrollHeight,180)+'px';}catch(error){clearDraftUI();}}
  function clearDraftUI(){promptInput.value='';selectedImages=[];promptInput.style.height='44px';renderImagePreviews();}
  // ========== RENDERING ==========
  function renderImagePreviews(){imagePreviewsContainer.innerHTML='';selectedImages.forEach((img,index)=>{const thumb=document.createElement('div');thumb.className='preview-thumb';const image=document.createElement('img');image.src=img.previewUrl;image.alt=`Attachment ${index+1}`;const remove=document.createElement('button');remove.className='remove-thumb';remove.type='button';remove.setAttribute('aria-label',`Remove attachment ${index+1}`);remove.textContent='×';image.addEventListener('click',e=>{e.stopPropagation();openCropModal(index);});remove.addEventListener('click',e=>{e.stopPropagation();selectedImages.splice(index,1);renderImagePreviews();saveDraft(activeChatId);});thumb.append(image,remove);imagePreviewsContainer.appendChild(thumb);});}
  function renderAllMessages(){removeLockOverlay();messagesDiv.innerHTML='';const column=document.createElement('div');column.className='message-column';messagesDiv.appendChild(column);if(chatHistory.length===0){const empty=document.createElement('div');empty.className='empty-state';empty.innerHTML=buildEmptyStateMarkup(false);column.appendChild(empty);return;}chatHistory.forEach(msg=>{const role=msg.role==='model'?'assistant':'user';const textPart=(msg.parts||[]).find(p=>p.text);const imageParts=(msg.parts||[]).filter(p=>p.inline_data);let text=textPart?.text||'';let imgHtml='';imageParts.forEach(part=>{const mime=String(part.inline_data.mime_type||'image/png').replace(/[^a-zA-Z0-9.+\/-]/g,'');imgHtml+=`<img src="data:${mime};base64,${part.inline_data.data}" class="chat-img" alt="Attachment">`;});renderMessage(role,escapeHtml(text).replace(/\n/g,'<br>')+imgHtml,null,false,role==='user');});requestAnimationFrame(()=>{messagesDiv.scrollTop=messagesDiv.scrollHeight;});}
  function sanitizeAssistantHtml(html){const template=document.createElement('template');template.innerHTML=html;const blocked=['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','TEXTAREA','SELECT','OPTION','VIDEO','AUDIO','SOURCE','META','LINK'];template.content.querySelectorAll('*').forEach(el=>{if(blocked.includes(el.tagName)){el.remove();return;}[...el.attributes].forEach(attr=>{const name=attr.name.toLowerCase();const value=attr.value.trim();if(name.startsWith('on'))el.removeAttribute(attr.name);if(name==='href'&&!/^(https?:|mailto:)/i.test(value))el.setAttribute('href','#');if(name==='src'&&!/^(https?:\/\/|data:image\/)/i.test(value))el.removeAttribute(attr.name);if(name==='target')el.setAttribute('rel','noopener noreferrer');});});return template.innerHTML;}
  function renderMessage(role,content,unused,smoothScroll=true,skipActions=false) {
    const div=document.createElement('div');
    div.className=`message ${role}`;
    if(role==='assistant') {
      const markedHtml=typeof marked!=='undefined'?marked.parse(content,{mangle:false,headerIds:false}):escapeHtml(content);
      div.innerHTML=sanitizeAssistantHtml(markedHtml);
      if(typeof renderMathInElement==='function') {
        renderMathInElement(div,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}],throwOnError:false});
      } else if(/(\$[^$]+\$|\\\\\(|\\\\\[)/.test(content)) {
        void loadMathRenderer(div);
      }
      attachCodeCopyButtons(div);
      if(!skipActions)addMessageActions(div,content,false);
    } else {
      div.innerHTML=content;
    }
    let column=messagesDiv.querySelector('.message-column');
    if(!column){column=document.createElement('div');column.className='message-column';messagesDiv.appendChild(column);}
    column.appendChild(div);
    if(smoothScroll)messagesDiv.scrollTop=messagesDiv.scrollHeight;
    return div;
  }
  function addMessageActions(div,content,skipActions){
  if(skipActions)return;
  const actions=document.createElement('div');
  actions.className='message-actions';
  const makeButton=(label,svg,handler,cls='')=>{
    const b=document.createElement('button'); b.type='button'; b.className=cls; b.setAttribute('aria-label',label); b.title=label; b.innerHTML=svg; b.onclick=handler; return b;
  };
  const copy=makeButton('Copy response','<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 16V6a2 2 0 0 1 2-2h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',async()=>{try{await navigator.clipboard.writeText(stripHtml(content));copy.setAttribute('aria-label','Copied');setTimeout(()=>{copy.setAttribute('aria-label','Copy response')},1200);}catch{copy.setAttribute('aria-label','Copy failed');setTimeout(()=>copy.setAttribute('aria-label','Copy response'),1200);}});
  const regen=makeButton('Regenerate response','<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0 1 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M20 5v6h-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',()=>regenerateResponse());
  const like=makeButton('Like','<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H4V10h3Zm0 10h8.4a2 2 0 0 0 1.96-1.61l1.1-5.5A2 2 0 0 0 16.5 10H13l.5-3.2A2.34 2.34 0 0 0 11.2 4.5L7 10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',()=>toggleFeedback('like',like),'like-btn');
  const dislike=makeButton('Dislike','<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V4H4v10h3Zm0-10h8.4a2 2 0 0 1 1.96 1.61l1.1 5.5A2 2 0 0 1 16.5 14H13l.5 3.2a2.34 2.34 0 0 1-2.3 2.3L7 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',()=>toggleFeedback('dislike',dislike),'dislike-btn');
  actions.append(copy,regen,like,dislike); div.appendChild(actions);
}
  function stripHtml(value){const temp=document.createElement('div');temp.innerHTML=value;return temp.textContent||temp.innerText||'';}
  function attachCodeCopyButtons(container){container.querySelectorAll('pre').forEach(pre=>{if(pre.querySelector('.copy-code-btn'))return;const btn=document.createElement('button');btn.className='copy-code-btn';btn.type='button';btn.textContent='Copy';btn.onclick=async()=>{try{await navigator.clipboard.writeText(pre.querySelector('code')?.innerText||'');btn.textContent='Copied';setTimeout(()=>btn.textContent='Copy',1200);}catch{btn.textContent='Failed';setTimeout(()=>btn.textContent='Copy',1200);}};pre.appendChild(btn);});}
  function showTyping(){removeTyping();const div=document.createElement('div');div.className='message assistant typing-message';div.id='typingIndicator';div.innerHTML='<span class="typing-dots" aria-label="Vexel is thinking"><span></span><span></span><span></span></span>';const column=messagesDiv.querySelector('.message-column')||messagesDiv;column.appendChild(div);messagesDiv.scrollTop=messagesDiv.scrollHeight;}
  function removeTyping(){document.getElementById('typingIndicator')?.remove();}
  // ========== IMAGE / PDF / VOICE / CAMERA / CROP ==========
  function handleImageSelection(event) {
    const files = Array.from(event.target.files);
    files.forEach(file => {
      if (selectedImages.length >= 4) { alert('Max 4 images'); return; }
      const reader = new FileReader();
      reader.onload = e => {
        const base64 = e.target.result.split(',')[1];
        selectedImages.push({ mimeType: file.type, data: base64, previewUrl: e.target.result, id: Date.now()+Math.random() });
        renderImagePreviews();
        saveDraft(activeChatId);
      };
      reader.readAsDataURL(file);
    });
    imageInput.value = '';
  }

  async function handlePDFSelection(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js', () => typeof window.pdfjsLib === 'object');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map(item => item.str).join(' ') + '\n';
      }
      promptInput.value = promptInput.value + '\n\n[PDF Content]:\n' + fullText.slice(0,5000);
    } catch(e) { alert('Failed to extract PDF text.'); }
    pdfInput.value = '';
  }

  function setupVoiceRecognition() {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!voiceToggleBtn) return;

    if (!SpeechRecognitionAPI) {
      voiceToggleBtn.title = 'Voice typing is not supported by this browser. Try Chrome.';
      return;
    }

    try {
      recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = navigator.language || 'en-US';

      recognition.onstart = () => {
        voiceStartPending = false;
        isRecording = true;
        voiceStartedAt = Date.now();
        voiceStatus.hidden = false;
        voiceStatus.classList.remove('is-message');
        voiceStatusText.textContent = 'Listening…';
        voiceTimer.hidden = false;
        voiceTimer.textContent = '00:00';
        voiceToggleBtn.classList.add('is-recording');
        voiceToggleBtn.setAttribute('aria-pressed', 'true');
        voiceToggleBtn.setAttribute('aria-label', 'Stop voice typing');
        voiceToggleBtn.title = 'Stop voice typing';
        clearTimeout(voiceHideHandle);
        clearInterval(voiceTimerHandle);
        voiceTimerHandle = window.setInterval(updateVoiceTimer, 250);
      };

      recognition.onresult = (event) => {
        let interimTranscript = '';
        for (let index = event.resultIndex || 0; index < event.results.length; index++) {
          const result = event.results[index];
          const transcript = result?.[0]?.transcript || '';
          if (result.isFinal && transcript) voiceFinalTranscript += transcript.trim() + ' ';
          else interimTranscript += transcript;
        }

        const finalText = voiceFinalTranscript.trim();
        const interimText = interimTranscript.trim();
        promptInput.value = [voiceBaseText, finalText, interimText].filter(Boolean).join(' ');
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));
        voiceStatusText.textContent = interimText ? 'Hearing you…' : 'Listening…';
      };

      recognition.onerror = (event) => {
        voiceStartPending = false;
        const messages = {
          'not-allowed': 'Microphone permission is blocked. Allow microphone access for Vexel in browser settings.',
          'service-not-allowed': 'The browser speech service is unavailable. Try Chrome or check your connection.',
          'audio-capture': 'No microphone was detected. Check your device microphone.',
          'network': 'Voice recognition could not connect. Check your internet connection.',
          'no-speech': 'No speech detected. Tap the microphone and try again.',
          'language-not-supported': 'This browser does not support the selected recognition language.',
          'aborted': 'Voice typing stopped.'
        };
        voiceErrorMessage = messages[event?.error] || 'Voice typing could not start. Check microphone permission and try again.';
        stopRecordingUI(voiceErrorMessage);
      };

      recognition.onend = () => {
        voiceStartPending = false;
        const message = voiceErrorMessage ||
          (voiceFinalTranscript.trim() ? 'Voice added to your message' : 'Voice typing stopped');
        stopRecordingUI(message);
        voiceErrorMessage = '';
      };
    } catch (error) {
      recognition = null;
      console.error('Voice recognition initialization failed:', error);
      voiceToggleBtn.title = 'Voice typing is unavailable in this browser.';
    }
  }

  function updateVoiceTimer() {
    if (!isRecording || !voiceTimer) return;
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - voiceStartedAt) / 1000));
    const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const seconds = String(elapsedSeconds % 60).padStart(2, '0');
    voiceTimer.textContent = minutes + ':' + seconds;
  }

  function startVoiceInput() {
    if (isRecording) {
      stopVoiceInput();
      return;
    }
    if (voiceStartPending) return;
    if (!recognition) {
      voiceStatus.hidden = false;
      voiceStatus.classList.add('is-message');
      voiceStatusText.textContent = 'Voice typing is not supported here. Try Chrome and allow microphone access.';
      voiceTimer.hidden = true;
      voiceStopBtn.hidden = true;
      clearTimeout(voiceHideHandle);
      voiceHideHandle = window.setTimeout(() => { voiceStatus.hidden = true; }, 6500);
      return;
    }

    voiceErrorMessage = '';
    voiceBaseText = promptInput.value.trimEnd();
    voiceFinalTranscript = '';
    voiceStatus.hidden = false;
    voiceStatus.classList.remove('is-message');
    voiceStatusText.textContent = 'Starting microphone…';
    voiceTimer.hidden = false;
    voiceTimer.textContent = '00:00';
    voiceStopBtn.hidden = false;
    clearTimeout(voiceHideHandle);

    try {
      voiceStartPending = true;
      recognition.start();
    } catch (error) {
      voiceStartPending = false;
      console.error('Voice recognition could not start:', error);
      const message = error?.name === 'NotAllowedError'
        ? 'Microphone permission is blocked. Allow microphone access for Vexel.'
        : 'Voice typing could not start. Wait a moment and try again.';
      stopRecordingUI(message);
    }
  }

  function stopVoiceInput() {
    if (!recognition) return;
    if (voiceStartPending && !isRecording) {
      voiceStartPending = false;
      try { recognition.abort(); } catch {}
      stopRecordingUI('Voice typing stopped');
      return;
    }
    if (!isRecording) return;
    voiceErrorMessage = voiceFinalTranscript.trim()
      ? 'Voice added to your message'
      : 'Voice typing stopped';
    try {
      recognition.stop();
    } catch (error) {
      console.warn('Voice recognition stop failed:', error);
      stopRecordingUI(voiceErrorMessage);
    }
  }

  function stopRecordingUI(message = 'Voice typing stopped') {
    isRecording = false;
    clearInterval(voiceTimerHandle);
    voiceTimerHandle = null;
    if (voiceToggleBtn) {
      voiceToggleBtn.classList.remove('is-recording');
      voiceToggleBtn.setAttribute('aria-pressed', 'false');
      voiceToggleBtn.setAttribute('aria-label', 'Start voice typing');
      voiceToggleBtn.title = 'Voice typing';
    }
    if (!voiceStatus || !voiceStatusText) return;

    voiceStatus.hidden = false;
    voiceStatus.classList.add('is-message');
    voiceStatusText.textContent = message;
    if (voiceTimer) voiceTimer.hidden = true;
    if (voiceStopBtn) voiceStopBtn.hidden = true;
    clearTimeout(voiceHideHandle);
    voiceHideHandle = window.setTimeout(() => {
      if (!isRecording) voiceStatus.hidden = true;
    }, 3600);
    promptInput?.focus();
  }

  async function openCamera() {
    const video = document.getElementById('cameraVideo');
    const modal = document.getElementById('cameraModal');

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      alert('Camera is not available in this browser or page. Make sure Vexel is opened with HTTPS.');
      return;
    }

    try {
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
      }

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
      } catch (firstError) {
        console.warn('Preferred camera request failed; retrying with a basic webcam request.', firstError);
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      cameraStream = stream;
      video.srcObject = stream;
      modal.classList.add('active');

      await new Promise(resolve => {
        if (video.readyState >= 1 && video.videoWidth > 0) {
          resolve();
          return;
        }
        const onLoaded = () => {
          video.removeEventListener('loadedmetadata', onLoaded);
          resolve();
        };
        video.addEventListener('loadedmetadata', onLoaded, { once: true });
      });

      try {
        await video.play();
      } catch (playError) {
        console.warn('Camera preview autoplay was blocked:', playError);
      }
    } catch (err) {
      console.error('Camera error:', err);
      const name = err?.name || '';
      let message = 'Vexel could not open your camera.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        message = 'Camera permission was denied. Allow camera access for Vexel in Chrome site settings, then try again.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        message = 'No camera was found on this device.';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        message = 'Your camera is already being used by another app or browser tab.';
      } else if (name === 'SecurityError') {
        message = 'The browser blocked camera access for security reasons. Open Vexel over HTTPS.';
      }
      alert(message);
      if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
      }
      modal.classList.remove('active');
    }
  }

  function toggleTorch() {
    if (!cameraStream) return;
    const track = cameraStream.getVideoTracks()[0];
    if (!track) return;

    const capabilities = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
    if (!capabilities.torch) {
      alert('Torch is not supported by this camera.');
      return;
    }

    const enabled = Boolean(track.getSettings().torch);
    track.applyConstraints({ advanced: [{ torch: !enabled }] })
      .then(() => {
        const button = document.getElementById('torchBtn');
        if (button) button.textContent = !enabled ? '💡✅' : '💡';
      })
      .catch(error => console.warn('Torch could not be toggled:', error));
  }

  function capturePhoto() {
    const video = document.getElementById('cameraVideo');

    if (!cameraStream || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      alert('The camera preview is not ready yet. Wait for the preview to appear, then press Capture.');
      return;
    }

    if (selectedImages.length >= 4) {
      alert('Max 4 images');
      closeCamera();
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      alert('Vexel could not capture the camera frame.');
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

    selectedImages.push({
      mimeType: 'image/jpeg',
      data: dataUrl.split(',')[1],
      previewUrl: dataUrl,
      id: Date.now() + Math.random()
    });

    renderImagePreviews();
    saveDraft(activeChatId);
    closeCamera();
  }

  function closeCamera() {
    if (cameraStream) { cameraStream.getTracks().forEach(track => track.stop()); cameraStream = null; }
    document.getElementById('cameraModal').classList.remove('active');
  }

  async function openCropModal(index) {
    try {
      await Promise.all([
        loadStyleOnce('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.css'),
        loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/cropperjs/1.5.13/cropper.min.js', () => typeof window.Cropper === 'function')
      ]);
      currentCropIndex = index;
      const img = selectedImages[index];
      document.getElementById('cropImage').src = img.previewUrl;
      document.getElementById('cropModal').classList.add('active');
      if (cropper) cropper.destroy();
      cropper = new Cropper(document.getElementById('cropImage'), {
        aspectRatio: NaN, viewMode: 1, autoCropArea: 0.8, responsive: true, background: false,
        zoomable: true, rotatable: true, scalable: true
      });
    } catch(error) {
      console.error('Image cropper failed to load:',error);
      alert('Image cropping is temporarily unavailable. You can still send the original image.');
    }
  }

  function applyCrop() {
    if (!cropper || currentCropIndex === null) return;
    const canvas = cropper.getCroppedCanvas();
    const dataUrl = canvas.toDataURL(selectedImages[currentCropIndex].mimeType);
    selectedImages[currentCropIndex].data = dataUrl.split(',')[1];
    selectedImages[currentCropIndex].previewUrl = dataUrl;
    cropper.destroy();
    cropper = null;
    document.getElementById('cropModal').classList.remove('active');
    renderImagePreviews();
    saveDraft(activeChatId);
  }

  function cancelCrop() {
    if (cropper) cropper.destroy();
    cropper = null;
    document.getElementById('cropModal').classList.remove('active');
    currentCropIndex = null;
  }

  // ========== IMAGE GENERATION ==========
  async function generateImage() {
    const description = promptInput.value.trim() || prompt('Describe the image you want to generate:');
    if (!description) return;
    renderMessage('user', escapeHtml(description).replace(/\n/g,'<br>'), null, true, false);
    chatHistory.push({ role: 'user', parts: [{ text: description }] });
    saveCurrentChatIfNeeded();

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(description)}?width=512&height=512&nologo=true`;
    try {
      const tempDiv = document.createElement('div');
      tempDiv.className = 'typing';
      tempDiv.innerHTML = '<span></span><span></span><span></span>';
      messagesDiv.appendChild(tempDiv);
      messagesDiv.scrollTop = messagesDiv.scrollHeight;

      const response = await fetch(url);
      const blob = await response.blob();
      const dataUrl = URL.createObjectURL(blob);
      tempDiv.remove();

      const imgMsg = document.createElement('div');
      imgMsg.className = 'message assistant';
      imgMsg.innerHTML = `<img src="${dataUrl}" class="chat-img" alt="Generated image" />`;
      messagesDiv.appendChild(imgMsg);
      messagesDiv.scrollTop = messagesDiv.scrollHeight;

      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result.split(',')[1];
        chatHistory.push({ role: 'model', parts: [{ inline_data: { mime_type: 'image/png', data: base64 } }] });
        saveCurrentChatIfNeeded();
      };
      reader.readAsDataURL(blob);
    } catch(err) { alert('Image generation failed.'); }
  }

  // ========== SHARE & DOWNLOAD ==========
  function shareChat() {
    let text = '';
    chatHistory.forEach(msg => {
      const role = msg.role === 'model' ? 'AI' : 'You';
      const textPart = msg.parts.find(p => p.text);
      if (textPart) text += `*${role}:* ${textPart.text}\n\n`;
    });
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const choice = confirm('Share via WhatsApp? Click OK for WhatsApp, Cancel to copy to clipboard.');
    if (choice) window.open(whatsappUrl, '_blank');
    else navigator.clipboard.writeText(text).then(() => alert('Copied to clipboard!'));
  }
  function downloadChat() {
    let text = '';
    chatHistory.forEach(msg => {
      const role = msg.role === 'model' ? 'AI' : 'You';
      const textPart = msg.parts.find(p => p.text);
      if (textPart) text += `**${role}:** ${textPart.text}\n\n`;
    });
    const blob = new Blob([text], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vexel-chat-${Date.now()}.md`;
    a.click();
  }

  // ========== SEND MESSAGE ==========
  async function sendMessage(regenerating=false) {
    if (isWaiting) return;
    const prompt = promptInput.value.trim();
    if (!prompt && selectedImages.length === 0 && !regenerating) return;
    const regeneratingCommittedTurn = Boolean(regenerating && lastTurnCommitted);

    if (!regenerating && !activeChatId && !isIncognito) {
      // createNewChat switches to the local chat before starting its background
      // cloud insert, so the AI request can begin without waiting on Supabase.
      void createNewChat(true);
      if (!activeChatId) return;
    }

    isWaiting = true;
    sendBtn.disabled = true;
    promptInput.disabled = true;
    removeTyping();
    let userParts = [];

    try {
      if (!regenerating) {
        lastTurnCommitted = false;
        if (prompt) userParts.push({ text: prompt });
        selectedImages.forEach((img) => userParts.push({
          inline_data: { mime_type: img.mimeType, data: img.data }
        }));
        const safePrompt = escapeHtml(prompt).replace(/\n/g, '<br>');
        const safeImages = selectedImages.map((img) =>
          `<img src="${img.previewUrl}" class="chat-img" alt="Attachment">`
        ).join('');
        renderMessage('user', safePrompt + safeImages, null, true, true);
        promptInput.value = '';
        promptInput.style.height = '44px';
        selectedImages = [];
        renderImagePreviews();
        saveDraft(activeChatId);
        lastUserPrompt = prompt;
        lastUserParts = userParts;
      } else {
        if (regeneratingCommittedTurn && chatHistory.at(-1)?.role === 'model') {
          chatHistory.pop();
          const chat = getChatById(activeChatId);
          if (chat) chat.messages = chatHistory;
          void queueCloudSave(activeChatId).catch(error => console.warn('Background chat save failed:', error));
        }
        // Remove the most recent assistant response/error from the visual thread.
        messagesDiv.querySelector('.message.assistant:last-of-type')?.remove();
        userParts = lastUserParts || [];
      }

      showTyping();
      const requestHistory = regeneratingCommittedTurn ? chatHistory.slice(0, -1) : chatHistory;
      const payload = {
        prompt: regenerating ? (lastUserPrompt || '') : prompt,
        history: requestHistory,
        images: userParts.filter((part) => part.inline_data).map((part) => ({
          mimeType: part.inline_data.mime_type,
          data: part.inline_data.data
        }))
      };

      const requestController = new AbortController();
      const requestTimeout = setTimeout(() => requestController.abort(), 55000);
      let res;
      try {
        res = await fetch('/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: requestController.signal
        });
      } finally {
        clearTimeout(requestTimeout);
      }
      const data = await res.json().catch(() => ({
        error: { message: 'The AI returned an invalid response. Please try again.' }
      }));

      removeTyping();
      if (!res.ok || data.error) {
        const message = data?.error?.message ||
          (res.status === 429
            ? 'Vexel is receiving too many requests. Please wait a moment and try again.'
            : 'Vexel could not complete the request. Please try again.');
        renderMessage('assistant', escapeHtml(message), null, true, false);
        return;
      }

      const reply = data.candidates?.[0]?.content?.parts?.find((part) => typeof part.text === 'string')?.text;
      if (typeof reply !== 'string') {
        renderMessage('assistant', 'Vexel returned an unexpected response. Please try again.', null, true, false);
        return;
      }

      renderMessage('assistant', reply, null, true, false);
      if (!regenerating || !regeneratingCommittedTurn) {
        chatHistory.push({ role: 'user', parts: userParts });
      }
      chatHistory.push({ role: 'model', parts: [{ text: reply }] });
      lastTurnCommitted = true;

      const chat = getChatById(activeChatId);
      if (chat && !isIncognito) {
        chat.messages = chatHistory;
        if (chat.title === 'New Chat') {
          const first = chatHistory.find((message) => message.role === 'user');
          const firstText = first?.parts?.find((part) => part.text)?.text;
          chat.title = firstText ? firstText.replace(/\s+/g, ' ').trim().slice(0, 70) : 'File chat';
        }
        chat.updatedAt = Date.now();
        renderChatList();
        await queueCloudSave(activeChatId);
      }
    } catch (error) {
      console.error('Send message error:', error);
      removeTyping();
      const message = error?.name === 'AbortError'
        ? 'Vexel timed out while waiting for the AI provider. Your message is still available—please try again.'
        : (error?.message?.toLowerCase().includes('network')
          ? 'Network error. Check your connection and try again.'
          : 'Vexel could not complete that request. Please try again.');
      renderMessage('assistant', escapeHtml(message), null, true, false);
    } finally {
      isWaiting = false;
      sendBtn.disabled = false;
      promptInput.disabled = false;
      promptInput.focus();
    }
  }
  async function saveCurrentChat(chatId=activeChatId){if(!chatId||isIncognito||!currentUser)return;const chat=getChatById(chatId);if(!chat||!chat.messagesLoaded)return;chat.messages=chatId===activeChatId?chatHistory:chat.messages;chat.updatedAt=Date.now();if(chat.title==='New Chat'&&chat.messages.length){const first=chat.messages.find(m=>m.role==='user');const text=first?.parts?.find(p=>p.text)?.text;chat.title=text?text.replace(/\s+/g,' ').trim().slice(0,70):'File chat';}try{await queueCloudSave(chatId);renderChatList();}catch(error){console.error('Save chat error:',error);throw error;}}
  function saveCurrentChatIfNeeded(){return saveCurrentChat(activeChatId);}
  function regenerateResponse() {
    if (isWaiting) return;
    // Preserve the exact state of the most recent attempted turn. In particular,
    // do not infer "committed" from an older assistant reply after a failed request.
    if (Array.isArray(lastUserParts) && lastUserPrompt !== null) {
      sendMessage(true);
      return;
    }
    // If the user switched conversations, derive the newest committed turn there.
    let latestUser = null;
    for (let n = chatHistory.length - 1; n >= 0; n--) {
      if (chatHistory[n]?.role === 'user') { latestUser = chatHistory[n]; break; }
    }
    if (!latestUser) return;
    lastUserPrompt = latestUser.parts?.find((part) => typeof part.text === 'string')?.text || '';
    lastUserParts = Array.isArray(latestUser.parts) ? latestUser.parts : [];
    lastTurnCommitted = chatHistory.at(-1)?.role === 'model';
    sendMessage(true);
  }
  async function clearCurrentChat(){if(isWaiting||!activeChatId)return;if(!confirm('Clear this conversation?'))return;chatHistory=[];const chat=getChatById(activeChatId);if(chat){chat.messages=[];chat.updatedAt=Date.now();try{await queueCloudSave(activeChatId);}catch(error){console.error('Clear chat error:',error);alert('The chat could not be cleared.');return;}}clearDraftUI();renderAllMessages();renderChatList();}
  function toggleFeedback(type,button){const key=feedbackStorageKey();if(!key||!activeChatId||isIncognito)return;let feedback={};try{feedback=JSON.parse(localStorage.getItem(key)||'{}');}catch{feedback={};}const assistantNodes=[...messagesDiv.querySelectorAll('.message.assistant')];const index=assistantNodes.indexOf(button.closest('.message.assistant'));const feedbackKey=`${activeChatId}:${index}`;feedback[feedbackKey]=feedback[feedbackKey]===type?null:type;localStorage.setItem(key,JSON.stringify(feedback));button.classList.toggle(type==='like'?'liked':'disliked',feedback[feedbackKey]===type);const sibling=type==='like'?button.nextElementSibling:button.previousElementSibling;sibling?.classList.remove(type==='like'?'disliked':'liked');}
  function toggleTheme(){
    document.body.classList.toggle('light-mode');
    const theme = document.body.classList.contains('light-mode') ? 'light' : 'dark';
    try { localStorage.setItem('vexel_theme', theme); } catch (error) { console.warn('Theme preference could not be saved:', error); }
    updateThemeIcon();
  }
  function updateThemeIcon(){
    const light = document.body.classList.contains('light-mode');
    const button = document.getElementById('themeHeaderBtn');
    if (button) {
      button.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
      button.title = light ? 'Switch to dark theme' : 'Switch to light theme';
    }
    const label = document.getElementById('themeMenuLabel');
    if (label) label.textContent = light ? 'Use dark theme' : 'Use light theme';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', light ? '#ffffff' : '#171717');
  }
  (function(){if(localStorage.getItem('vexel_theme')==='light')document.body.classList.add('light-mode');updateThemeIcon();})();

  (() => {
    const banner = document.getElementById('installBanner');
    const installButton = document.getElementById('installNowBtn');
    const laterButton = document.getElementById('installLaterBtn');
    const bannerText = document.getElementById('installBannerText');
    let deferredInstallPrompt = null;
    const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const chromeBrowser = /Chrome|CriOS/i.test(navigator.userAgent) && !/Edg|OPR|SamsungBrowser/i.test(navigator.userAgent);
    const dismissalKey = 'vexel-install-dismissed-at';
    const dismissedRecently = () => {
      try { return Date.now() - Number(localStorage.getItem(dismissalKey) || 0) < 7 * 24 * 60 * 60 * 1000; }
      catch { return false; }
    };
    const showBanner = () => {
      if (!banner || installed() || !chromeBrowser || dismissedRecently()) return;
      if (deferredInstallPrompt) {
        installButton.textContent = 'Install app';
        bannerText.textContent = 'Add Vexel to your device for a faster, app-like experience.';
      } else {
        installButton.textContent = 'How to install';
        bannerText.textContent = 'In Chrome, open the ⋮ menu and choose “Install app” or “Install page as app” if available.';
      }
      banner.classList.add('visible');
    };
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      setTimeout(showBanner, 1800);
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      banner?.classList.remove('visible');
    });
    installButton?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) {
        alert('In Chrome, open the three-dot menu (⋮) and choose “Install app” or “Install page as app” when it is available.');
        return;
      }
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      banner?.classList.remove('visible');
    });
    laterButton?.addEventListener('click', () => {
      banner?.classList.remove('visible');
      try { localStorage.setItem(dismissalKey, String(Date.now())); } catch {}
    });
    window.addEventListener('load', () => setTimeout(showBanner, 2600), { once: true });
  })();

  function getInitials(username){const value=String(username||'V').trim();const parts=value.split(/[\s_-]+/).filter(Boolean);if(parts.length>=2)return `${parts[0][0]}${parts[1][0]}`.toUpperCase();return value.slice(0,1).toUpperCase();}
  function updateAuthUI(){
    const loggedIn = Boolean(currentUser);
    const username = currentUser?.user_metadata?.username || currentUser?.email?.split('@')[0] || 'User';
    const displayName = currentUser?.user_metadata?.display_name || username;
    const avatarColor = currentUser?.user_metadata?.profile_color || '#8b7cf6';
    const initials = getInitials(displayName);

    [profileAvatar, headerProfileAvatar].forEach(el => {
      if (el) el.textContent = initials;
    });

    profileName.textContent = loggedIn ? displayName : 'Guest';
    profileState.textContent = loggedIn ? 'Signed in' : 'Not signed in';
    [profileAvatar, headerProfileAvatar].forEach(el => { if (el) el.style.backgroundColor = loggedIn ? avatarColor : ''; });
    accountMenuName.textContent = loggedIn ? displayName : 'Guest';
    if (personalizeProfileBtn) personalizeProfileBtn.hidden = !loggedIn;
    if (menuPasskeyBtn) menuPasskeyBtn.hidden = !loggedIn;
    accountMenuEmail.textContent = loggedIn ? 'Vexel account' : 'Not signed in';

    // Account-menu authentication actions:
    // logged out -> Log in + Sign up
    // logged in  -> Log out only
    menuLoginLink.hidden = loggedIn;
    menuSignupLink.hidden = loggedIn;
    menuLogoutBtn.hidden = !loggedIn;
    const themeMenuBtn = document.getElementById('themeMenuBtn');
    if (themeMenuBtn) themeMenuBtn.hidden = false;

    // Header authentication actions:
    // logged out -> Log in + Sign up
    // logged in  -> neither
    const signupLink = document.getElementById('signupLink');
    const loginLink = document.getElementById('loginLink');
    if (signupLink) signupLink.hidden = loggedIn;
    if (loginLink) loginLink.hidden = loggedIn;

    updateLockButtonState();
  }
  function toggleAccountMenu(forceOpen=null,fromHeader=false){const shouldOpen=forceOpen===null?accountMenu.hidden:forceOpen;accountMenu.hidden=!shouldOpen;accountMenu.classList.toggle('from-header',Boolean(fromHeader&&shouldOpen));profileButton.setAttribute('aria-expanded',String(shouldOpen));headerProfileButton?.setAttribute('aria-expanded',String(shouldOpen));}
  function closeAccountMenu(){accountMenu.hidden=true;accountMenu.classList.remove('from-header');profileButton.setAttribute('aria-expanded','false');headerProfileButton?.setAttribute('aria-expanded','false');}
  function openProfileModal() {
    if (!currentUser) return;
    const metadata = currentUser.user_metadata || {};
    document.getElementById('profileDisplayNameInput').value = metadata.display_name || metadata.username || '';
    document.getElementById('profileAccentInput').value = metadata.profile_color || '#8b7cf6';
    document.getElementById('profileModalError').textContent = '';
    document.getElementById('profileModal').classList.add('active');
    document.body.classList.add('modal-open');
    setTimeout(() => document.getElementById('profileDisplayNameInput').focus(), 0);
  }
  function closeProfileModal() {
    document.getElementById('profileModal').classList.remove('active');
    document.body.classList.remove('modal-open');
  }
  async function saveProfile() {
    const errorEl = document.getElementById('profileModalError');
    const saveBtn = document.getElementById('saveProfileButton');
    const displayName = document.getElementById('profileDisplayNameInput').value.trim();
    const colour = document.getElementById('profileAccentInput').value;
    if (!currentUser || !supabaseClient) { errorEl.textContent = 'Please sign in before editing your profile.'; return; }
    if (!displayName || displayName.length > 32) { errorEl.textContent = 'Enter a display name from 1 to 32 characters.'; return; }
    const allowedColours = ['#8b7cf6','#4f91ff','#24a98a','#d76a9e','#e49b45'];
    if (!allowedColours.includes(colour)) { errorEl.textContent = 'Choose one of the available avatar colours.'; return; }
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…'; errorEl.textContent = '';
    try {
      const { data, error } = await supabaseClient.auth.updateUser({ data: { display_name: displayName, profile_color: colour } });
      if (error) throw error;
      currentUser = data.user || currentUser;
      updateAuthUI();
      closeProfileModal();
    } catch (error) {
      console.error('Profile update failed:', error);
      errorEl.textContent = error?.message || 'Vexel could not save your profile. Please try again.';
    } finally {
      saveBtn.disabled = false; saveBtn.textContent = 'Save changes';
    }
  }
  async function createPasskey() {
    closeAccountMenu();
    if (!currentUser || !supabaseClient) { alert('Please sign in before creating a passkey.'); return; }
    if (!window.isSecureContext || !navigator.credentials || typeof supabaseClient.auth.registerPasskey !== 'function') {
      alert('Passkeys are not available in this browser session. Update Vexel and use the secure HTTPS website, then try again.');
      return;
    }
    if (menuPasskeyBtn) { menuPasskeyBtn.disabled = true; menuPasskeyBtn.textContent = 'Creating passkey…'; }
    try {
      const { data, error } = await supabaseClient.auth.registerPasskey();
      if (error) throw error;
      alert('Passkey created successfully. You can now use your device or password manager to sign in.');
      console.info('Vexel passkey registered:', data?.id || 'created');
    } catch (error) {
      console.error('Passkey registration failed:', error);
      const code = String(error?.code || error?.name || '');
      const message = code.includes('passkey_disabled')
        ? 'Passkeys are not enabled for this Supabase project yet. The site owner must enable Authentication → Passkeys and configure the Vexel domain in Supabase.'
        : (error?.message || 'Vexel could not create a passkey. Check the Supabase Passkeys setting and try again.');
      alert(message);
    } finally {
      if (menuPasskeyBtn) { menuPasskeyBtn.disabled = false; menuPasskeyBtn.textContent = 'Create a passkey'; }
    }
  }
  window.openProfileModal = openProfileModal;
  window.closeProfileModal = closeProfileModal;
  window.saveProfile = saveProfile;
  window.createPasskey = createPasskey;

  async function logout(){
  if(!supabaseClient)return;

  menuLogoutBtn.disabled=true;

  try{
    const {error}=await supabaseClient.auth.signOut();

    if(error)throw error;

  }catch(error){
    console.error('Logout error:',error);
    alert('Vexel could not log you out. Please try again.');

  }finally{
    menuLogoutBtn.disabled=false;
    closeAccountMenu();
  }
}
