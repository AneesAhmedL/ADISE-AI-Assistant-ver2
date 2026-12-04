
document.addEventListener("DOMContentLoaded", () => {
    const inputField = document.getElementById("userInput");
    const sendBtn = document.getElementById("sendBtn");
    const chatContainer = document.getElementById("chatMessages");
    const newChatBtn = document.getElementById("newChatBtn");
    const threadsContainer = document.getElementById("threadsList");

    if (
        !inputField ||
        !sendBtn ||
        !chatContainer ||
        !newChatBtn ||
        !threadsContainer
    ) {
        console.error("[ADISE] Required chat elements are missing.");
        return;
    }

    let currentSessionId =
        localStorage.getItem("current_session_id") || null;

    let isSending = false;

    // ========================================================
    // FORMATTED AI CONTENT
    // ========================================================

    function renderFormattedContent(element, text) {
        const content = String(text || "");

        if (
            typeof marked !== "undefined" &&
            typeof DOMPurify !== "undefined"
        ) {
            try {
                const html = marked.parse(content);

                element.innerHTML = DOMPurify.sanitize(html);

                if (typeof renderMathInElement === "function") {
                    renderMathInElement(element, {
                        delimiters: [
                            { left: "$$", right: "$$", display: true },
                            { left: "$", right: "$", display: false },
                            { left: "\\[", right: "\\]", display: true },
                            { left: "\\(", right: "\\)", display: false }
                        ],
                        throwOnError: false
                    });
                }

                return;

            } catch (error) {
                console.error("[ADISE] Formatting error:", error);
            }
        }

        element.textContent = content;
    }

    // ========================================================
    // SCROLL TO BOTTOM
    // ========================================================

    function scrollToBottom() {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    // ========================================================
    // CREATE USER MESSAGE
    // ========================================================

    function renderUserBubble(text) {
        const messageWrapper = document.createElement("div");
        messageWrapper.className = "message user-message";

        const messageContent = document.createElement("div");
        messageContent.className = "message-content";

        messageContent.textContent = String(text || "");

        messageWrapper.appendChild(messageContent);
        chatContainer.appendChild(messageWrapper);

        scrollToBottom();
    }

    // ========================================================
    // SOURCE URL VALIDATION
    // ========================================================

    function getSafeSourceURL(value) {
        try {
            const url = new URL(String(value || ""));

            if (
                url.protocol !== "https:" &&
                url.protocol !== "http:"
            ) {
                return null;
            }

            if (url.username || url.password) {
                return null;
            }

            return url.href;

        } catch (error) {
            return null;
        }
    }

    // ========================================================
    // RENDER SOURCES
    // ========================================================

    function renderSources(parentElement, sources) {
        if (!Array.isArray(sources) || sources.length === 0) {
            return;
        }

        const validSources = sources
            .map(source => {
                if (!source || typeof source !== "object") {
                    return null;
                }

                const safeURL = getSafeSourceURL(source.url);

                if (!safeURL) {
                    return null;
                }

                return {
                    title: String(
                        source.title || "Untitled source"
                    ),
                    website: String(
                        source.website || new URL(safeURL).hostname
                    ),
                    url: safeURL,
                    published_date: String(
                        source.published_date || ""
                    )
                };
            })
            .filter(Boolean);

        if (validSources.length === 0) {
            return;
        }

        const sourcesSection = document.createElement("section");
        sourcesSection.className = "sources-section";

        const heading = document.createElement("h4");
        heading.className = "sources-heading";
        heading.textContent = "Sources";

        sourcesSection.appendChild(heading);

        validSources.forEach(source => {
            const sourceCard = document.createElement("div");
            sourceCard.className = "source-card";

            const sourceInfo = document.createElement("div");
            sourceInfo.className = "source-info";

            const sourceTitle = document.createElement("div");
            sourceTitle.className = "source-title";
            sourceTitle.textContent = source.title;

            const sourceWebsite = document.createElement("div");
            sourceWebsite.className = "source-website";
            sourceWebsite.textContent = source.website;

            sourceInfo.appendChild(sourceTitle);
            sourceInfo.appendChild(sourceWebsite);

            if (source.published_date) {
                const publishedDate = document.createElement("div");

                publishedDate.className = "source-date";
                publishedDate.textContent =
                    "Published: " + source.published_date;

                sourceInfo.appendChild(publishedDate);
            }

            const sourceButton = document.createElement("a");

            sourceButton.className = "source-open-button";
            sourceButton.textContent = "Open Source";
            sourceButton.href = source.url;
            sourceButton.target = "_blank";
            sourceButton.rel = "noopener noreferrer";

            sourceCard.appendChild(sourceInfo);
            sourceCard.appendChild(sourceButton);

            sourcesSection.appendChild(sourceCard);
        });

        if (sourcesSection.children.length > 1) {
            parentElement.appendChild(sourcesSection);
        }
    }

    // ========================================================
    // CREATE AI MESSAGE
    // ========================================================

    function renderBotBubble(text, sources = []) {
        const messageWrapper = document.createElement("div");
        messageWrapper.className = "message bot-message";

        const messageContent = document.createElement("div");
        messageContent.className = "message-content";

        renderFormattedContent(messageContent, text);

        messageWrapper.appendChild(messageContent);

        renderSources(messageWrapper, sources);

        chatContainer.appendChild(messageWrapper);

        scrollToBottom();
    }

    // ========================================================
    // ERROR MESSAGE
    // ========================================================

    function renderErrorBubble(text) {
        const messageWrapper = document.createElement("div");
        messageWrapper.className = "message error-message";

        const messageContent = document.createElement("div");
        messageContent.className = "message-content";

        messageContent.textContent = String(text || "Something went wrong.");

        messageWrapper.appendChild(messageContent);
        chatContainer.appendChild(messageWrapper);

        scrollToBottom();
    }

    // ========================================================
    // WELCOME MESSAGE
    // ========================================================

    function renderWelcomeMessage() {
        chatContainer.innerHTML = "";

        const welcome = document.createElement("div");
        welcome.className = "welcome-message";

        const heading = document.createElement("h2");
        heading.textContent = "Welcome to ADISE";

        const description = document.createElement("p");
        description.textContent =
            "Your AI assistant. Ask anything to get started.";

        welcome.appendChild(heading);
        welcome.appendChild(description);

        chatContainer.appendChild(welcome);
    }

    // ========================================================
    // LOADING INDICATOR
    // ========================================================

    function showTypingIndicator() {
        const typing = document.createElement("div");

        typing.className = "message bot-message typing-indicator";
        typing.id = "adiseTypingIndicator";
        typing.textContent = "ADISE is thinking...";

        chatContainer.appendChild(typing);

        scrollToBottom();

        return typing;
    }

    function removeTypingIndicator() {
        const typing = document.getElementById(
            "adiseTypingIndicator"
        );

        if (typing) {
            typing.remove();
        }
    }

    // ========================================================
    // UPDATE SEND BUTTON
    // ========================================================

    function setSendingState(state) {
        isSending = state;
        sendBtn.disabled = state;
        inputField.disabled = state;

        if (state) {
            sendBtn.textContent = "Sending...";
        } else {
            sendBtn.textContent = "Send";
            inputField.disabled = false;
            sendBtn.disabled = false;
        }
    }

    // ========================================================
    // LOAD SIDEBAR THREADS
    // ========================================================

    async function loadSidebarThreads() {
        try {
            const response = await fetch("/get_threads", {
                method: "GET",
                credentials: "same-origin"
            });

            if (response.status === 401) {
                window.location.href = "/login_page";
                return;
            }

            if (!response.ok) {
                throw new Error("Unable to load chat threads.");
            }

            const data = await response.json();

            threadsContainer.innerHTML = "";

            const threads = Array.isArray(data.threads)
                ? data.threads
                : [];

            if (threads.length === 0) {
                const empty = document.createElement("p");

                empty.className = "empty-threads";
                empty.textContent = "No previous conversations";

                threadsContainer.appendChild(empty);
                return;
            }

            threads.forEach(thread => {
                const button = document.createElement("button");

                button.type = "button";
                button.className = "thread-item";

                if (thread.session_id === currentSessionId) {
                    button.classList.add("active");
                }

                button.textContent =
                    thread.title || "Untitled Chat";

                button.addEventListener("click", async () => {
                    if (isSending) return;

                    currentSessionId = thread.session_id;

                    localStorage.setItem(
                        "current_session_id",
                        currentSessionId
                    );

                    updateActiveThread();
                    await loadThreadMessages(currentSessionId);
                });

                threadsContainer.appendChild(button);
            });

            updateActiveThread();

        } catch (error) {
            console.error("[ADISE] Thread loading error:", error);
        }
    }

    // ========================================================
    // UPDATE ACTIVE THREAD
    // ========================================================

    function updateActiveThread() {
        const threadButtons =
            threadsContainer.querySelectorAll(".thread-item");

        threadButtons.forEach(button => {
            button.classList.remove("active");
        });

        threadButtons.forEach(button => {
            const title = button.textContent;

            const matchingThread = button.dataset.sessionId;

            if (
                matchingThread &&
                matchingThread === currentSessionId
            ) {
                button.classList.add("active");
            }
        });
    }

    // ========================================================
    // LOAD OLD CHAT MESSAGES
    // ========================================================

    async function loadThreadMessages(sessionId) {
        if (!sessionId) {
            renderWelcomeMessage();
            return;
        }

        try {
            chatContainer.innerHTML = "";

            const response = await fetch(
                "/get_thread_messages/" +
                encodeURIComponent(sessionId),
                {
                    method: "GET",
                    credentials: "same-origin"
                }
            );

            if (response.status === 401) {
                window.location.href = "/login_page";
                return;
            }

            if (!response.ok) {
                throw new Error("Unable to load chat messages.");
            }

            const data = await response.json();

            const messages = Array.isArray(data.messages)
                ? data.messages
                : [];

            if (messages.length === 0) {
                renderWelcomeMessage();
                return;
            }

            messages.forEach(message => {
                renderUserBubble(message.user || "");

                renderBotBubble(
                    message.bot || "",
                    message.sources || []
                );
            });

            scrollToBottom();

        } catch (error) {
            console.error("[ADISE] History loading error:", error);

            renderErrorBubble(
                "Unable to load this conversation. Please try again."
            );
        }
    }

    // ========================================================
    // SEND MESSAGE
    // ========================================================

    async function sendMessage() {
        if (isSending) return;

        const message = inputField.value.trim();

        if (!message) return;

        inputField.value = "";

        renderUserBubble(message);

        setSendingState(true);

        const typingIndicator = showTypingIndicator();

        try {
            const response = await fetch("/chat", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "same-origin",
                body: JSON.stringify({
                    message: message,
                    session_id: currentSessionId
                })
            });

            const data = await response.json();

            removeTypingIndicator();

            if (response.status === 401 || response.status === 403) {
                renderErrorBubble(
                    data.reply || "Please log in again."
                );

                if (response.status === 401) {
                    window.location.href = "/login_page";
                }

                return;
            }

            if (!response.ok) {
                renderErrorBubble(
                    data.reply || "Unable to process your message."
                );

                return;
            }

            // Keep the same session ID for this conversation.
            if (data.session_id) {
                currentSessionId = data.session_id;

                localStorage.setItem(
                    "current_session_id",
                    currentSessionId
                );
            }

            // Render AI response and its Tavily sources.
            renderBotBubble(
                data.reply || "ADISE did not return a response.",
                data.sources || []
            );

            await loadSidebarThreads();

        } catch (error) {
            removeTypingIndicator();

            console.error("[ADISE] Send message error:", error);

            renderErrorBubble(
                "Connection error. Please check your internet connection and try again."
            );

        } finally {
            removeTypingIndicator();
            setSendingState(false);
            inputField.focus();
        }
    }

    // ========================================================
    // NEW CHAT
    // ========================================================

    newChatBtn.addEventListener("click", () => {
        if (isSending) return;

        currentSessionId = null;

        localStorage.removeItem("current_session_id");

        renderWelcomeMessage();

        updateActiveThread();

        inputField.value = "";
        inputField.focus();
    });

    // ========================================================
    // SEND BUTTON
    // ========================================================

    sendBtn.addEventListener("click", sendMessage);

    // ========================================================
    // ENTER TO SEND
    // ========================================================

    inputField.addEventListener("keydown", event => {
        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {
            event.preventDefault();
            sendMessage();
        }
    });

    // ========================================================
    // INITIALIZE APPLICATION
    // ========================================================

    async function initializeApp() {
        await loadSidebarThreads();

        if (currentSessionId) {
            await loadThreadMessages(currentSessionId);
        } else {
            renderWelcomeMessage();
        }

        inputField.focus();
    }

    initializeApp();
});
