document.addEventListener("DOMContentLoaded", () => {
  const userInput = document.getElementById("user-input");
  const sendBtn = document.getElementById("send-btn");
  const chatBox = document.getElementById("chat-box");
  const newChatBtn = document.getElementById("new-chat-btn");
  const chatHistoryList = document.getElementById("chat-history-list");
  const chatTitle = document.getElementById("chat-title");
  const languageSelect = document.getElementById("language-select");

  let allChats = {};
  let activeChatId = null;

  const uiDefaults = {
    language: "en",
  };

  const getUiPrefs = () => {
    const savedPrefs = localStorage.getItem("uiPrefs");
    if (!savedPrefs) return uiDefaults;
    try {
      return { ...uiDefaults, ...JSON.parse(savedPrefs) };
    } catch (error) {
      return uiDefaults;
    }
  };

  const setUiPrefs = (prefs) => {
    localStorage.setItem("uiPrefs", JSON.stringify(prefs));
  };

  const getGreeting = (language) => {
    if (language === "id") {
      return "Halo! Saya asisten kesehatan AI Anda. Silakan jelaskan gejala yang Anda rasakan.";
    }
    return "Hello! I'm your AI health assistant. Please describe the symptoms you're experiencing.";
  };

  const createNewChat = () => {
    const { language } = getUiPrefs();
    const newChatId = `chat_${Date.now()}`;
    const newChatTitle =
      language === "id"
        ? `Obrolan Baru #${Object.keys(allChats).length + 1}`
        : `New Chat #${Object.keys(allChats).length + 1}`;
    allChats[newChatId] = {
      title: newChatTitle,
      // History sent to the AI model
      modelHistory: [],
      // Messages shown in the UI
      displayMessages: [
        {
          sender: "bot",
          text: getGreeting(language),
        },
      ],
    };
    setActiveChat(newChatId);
    saveChatsToLocalStorage();
    renderChatHistoryList();
  };

  const setActiveChat = (chatId) => {
    if (!allChats[chatId]) return;
    activeChatId = chatId;
    const chat = allChats[chatId];
    chatTitle.textContent = chat.title;
    renderChatMessages(chatId);
    updateHistoryListUI();
    userInput.focus();
  };

  const renderChatMessages = (chatId) => {
    chatBox.innerHTML = "";
    const chat = allChats[chatId];
    chat.displayMessages.forEach((msg) =>
      appendMessage(msg.text, msg.sender, false),
    );
  };

  const renderChatHistoryList = () => {
    chatHistoryList.innerHTML = "";
    // Sort chats from newest to oldest
    const sortedChatIds = Object.keys(allChats).sort((a, b) =>
      b.localeCompare(a),
    );

    sortedChatIds.forEach((chatId) => {
      const item = document.createElement("div");
      item.className = "history-item";
      item.textContent = allChats[chatId].title;
      item.dataset.chatId = chatId;
      item.addEventListener("click", () => setActiveChat(chatId));
      chatHistoryList.appendChild(item);
    });
    updateHistoryListUI();
  };

  const updateHistoryListUI = () => {
    document.querySelectorAll(".history-item").forEach((item) => {
      if (item.dataset.chatId === activeChatId) {
        item.classList.add("active");
      } else {
        item.classList.remove("active");
      }
    });
  };

  const saveChatsToLocalStorage = () => {
    localStorage.setItem("allChats", JSON.stringify(allChats));
  };

  const loadChatsFromLocalStorage = () => {
    const savedChats = localStorage.getItem("allChats");
    if (savedChats) {
      allChats = JSON.parse(savedChats);
      Object.values(allChats).forEach((chat) => {
        if (chat.title && chat.title.startsWith("Obrolan Baru")) {
          chat.title = chat.title.replace("Obrolan Baru", "New Chat");
        }
        if (Array.isArray(chat.displayMessages) && chat.displayMessages[0]) {
          const firstMessage = chat.displayMessages[0];
          if (
            firstMessage.sender === "bot" &&
            firstMessage.text ===
              "Halo! Saya asisten kesehatan AI Anda. Silakan jelaskan gejala yang Anda rasakan."
          ) {
            firstMessage.text =
              "Hello! I'm your AI health assistant. Please describe the symptoms you're experiencing.";
          }
        }
      });
      const chatIds = Object.keys(allChats).sort((a, b) => b.localeCompare(a));
      if (chatIds.length > 0) {
        activeChatId = chatIds[0]; // Open the newest chat
      }
    }
  };

  const sendMessage = async () => {
    const { language } = getUiPrefs();
    const messageText = userInput.value.trim();
    if (!messageText || !activeChatId) return;

    const currentChat = allChats[activeChatId];

    appendMessage(messageText, "user", true);
    currentChat.modelHistory.push({
      role: "user",
      parts: [{ text: messageText }],
    });

    userInput.value = "";
    userInput.style.height = "auto";
    setLoading(true);

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageText,
          history: currentChat.modelHistory.slice(0, -1),
          language,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || `HTTP error! status: ${response.status}`,
        );
      }

      const data = await response.json();
      appendMessage(data.response, "bot", true);
      currentChat.modelHistory.push({
        role: "model",
        parts: [{ text: data.response }],
      });

      if (currentChat.displayMessages.length === 3) {
        // Bot (initial) + User (1) + Bot (1)
        currentChat.title =
          messageText.substring(0, 30) + (messageText.length > 30 ? "..." : "");
        chatTitle.textContent = currentChat.title;
        renderChatHistoryList();
      }
    } catch (error) {
      console.error("Error:", error);
      const fallbackError =
        language === "id"
          ? `Maaf, terjadi kesalahan: ${error.message}`
          : `Sorry, an error occurred: ${error.message}`;
      appendMessage(fallbackError, "bot", true);
    } finally {
      setLoading(false);
      saveChatsToLocalStorage();
    }
  };

  const appendMessage = (text, sender, shouldSave = true) => {
    if (shouldSave && activeChatId) {
      allChats[activeChatId].displayMessages.push({ sender, text });
    }

    const messageWrapper = document.createElement("div");
    messageWrapper.className = `message ${sender}-message`;
    const textBubble = document.createElement("div");
    textBubble.className = "text-bubble";
    const messagePara = document.createElement("p");
    messagePara.innerHTML = marked.parse(text);
    textBubble.appendChild(messagePara);

    messageWrapper.appendChild(textBubble);
    chatBox.appendChild(messageWrapper);
    chatBox.scrollTop = chatBox.scrollHeight;
  };

  const setLoading = (isLoading) => {
    userInput.disabled = isLoading;
    sendBtn.disabled = isLoading;
    const typingIndicator = chatBox.querySelector(".typing-indicator");
    if (isLoading) {
      if (!typingIndicator) {
        const indicator = document.createElement("div");
        indicator.className = "message bot-message typing-indicator";
        indicator.innerHTML = `
                    <div class="text-bubble"><div class="dot-flashing"></div></div>`;
        chatBox.appendChild(indicator);
        chatBox.scrollTop = chatBox.scrollHeight;
      }
    } else {
      if (typingIndicator) typingIndicator.remove();
    }
  };

  // Event Listeners
  newChatBtn.addEventListener("click", createNewChat);
  sendBtn.addEventListener("click", sendMessage);
  languageSelect.addEventListener("change", () => {
    const prefs = getUiPrefs();
    setUiPrefs({ ...prefs, language: languageSelect.value });
  });
  userInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = userInput.scrollHeight + "px";
  });

  // Initialization
  const init = () => {
    const prefs = getUiPrefs();
    languageSelect.value = prefs.language;
    loadChatsFromLocalStorage();
    if (Object.keys(allChats).length === 0) {
      createNewChat();
    } else {
      renderChatHistoryList();
      setActiveChat(activeChatId);
    }
  };

  init();
});
