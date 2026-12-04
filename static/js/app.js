
document.addEventListener("DOMContentLoaded", () => {
    const inputField = document.getElementById("userInput");
    const sendBtn = document.getElementById("sendBtn");
    const chatContainer = document.getElementById("chatMessages");
    const newChatBtn = document.getElementById("newChatBtn");
    const threadsContainer = document.getElementById("threadsList");

    let currentSessionId =
        localStorage.getItem("current_session_id") || null;

    let isProcessing = false;
    let isLoadingThread = false;

    // --------------------------------------------------
    // SAFE MARKDOWN + PLAIN-TEXT LINKS + KATEX
    // --------------------------------------------------

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function createPlainTextLinkRenderer() {
        const renderer = new window.marked.Renderer();

        // Supports both modern and older Marked renderer signatures.
        renderer.link = function (token, title, text) {
            let href;
            let label;

            if (typeof token === "object" && token !== null) {
                href = token.href || "";
                label = token.text || token.href || "";
            } else {
                href = token || "";
                label = text || href;
            }

            // Display links as text instead of clickable anchors.
            return `${escapeHTML(label)} (${escapeHTML(href)})`;
        };

        return renderer;
    }

    function renderFormattedContent(element, text) {
        const rawText = String(text ?? "");

        if (!window.marked || !window.DOMPurify) {
            element.textContent = rawText;
            return;
        }

        try {
            const renderer = createPlainTextLinkRenderer();

            let html = window.marked.parse(rawText, {
                renderer: renderer,
                gfm: true,
                breaks: false
            });

            // Sanitize HTML before inserting it into the page.
            html = window.DOMPurify.sanitize(html, {
                USE_PROFILES: { html: true }
            });

            element.innerHTML = html;

            // Render mathematical equations.
            if (window.renderMathInElement) {
                window.renderMathInElement(element, {
                    delimiters: [
                        { left: "$$", right: "$$", display: true },
                        { left: "$", right: "$", display: false },
                        { left: "\\(", right: "\\)", display: false },
                        { left: "\\[", right: "\\]", display: true }
                    ],
                    throwOnError: false
                });
            }

        } catch (error) {
            console.error("Message rendering error:", error);
            element.textContent = rawText;
        }
    }


    // --------------------------------------------------
    // UI CONTROL
    // --------------------------------------------------

    function lockUI() {
        isProcessing = true;

        if (sendBtn) {
            sendBtn.disabled = true;
            sendBtn.innerText = "Thinking...";
        }

        if (inputField) {
            inputField.disabled = true;
        }

        if (newChatBtn) {
            newChatBtn.disabled = true;
        }
    }

    function unlockUI() {
        isProcessing = false;

        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerText = "Send";
        }

        if (inputField) {
            inputField.disabled = false;
            inputField.focus();
        }

        if (newChatBtn) {
            newChatBtn.disabled = false;
        }
    }


    // --------------------------------------------------
    // CHAT MESSAGE RENDERING
    // --------------------------------------------------

    function renderUserBubble(text) {
        if (!chatContainer) return;

        const userBubble = document.createElement("div");

        userBubble.className = "message user";
        userBubble.textContent = String(text ?? "");

        chatContainer.appendChild(userBubble);

        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    function renderBotBubble(text) {
        if (!chatContainer) return;

        const botBubble = document.createElement("div");

        botBubble.className = "message bot";

        renderFormattedContent(botBubble, text);

        chatContainer.appendChild(botBubble);

        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    function renderErrorBubble(text) {
        if (!chatContainer) return;

        const errorBubble = document.createElement("div");

        errorBubble.className = "message bot error";
        errorBubble.textContent = String(text);

        chatContainer.appendChild(errorBubble);

        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    function renderWelcomeMessage() {
        if (!chatContainer) return;

        chatContainer.innerHTML = "";

        const welcome = document.createElement("div");

        welcome.className = "message bot";
        welcome.textContent =
            "Welcome to ADISE Chatbot! Ask ADISE anything you want to know.";

        chatContainer.appendChild(welcome);
    }


    // --------------------------------------------------
    // LOAD SIDEBAR THREADS
    // --------------------------------------------------

    async function loadSidebarThreads() {
        if (!threadsContainer) return;

        try {
            const response = await fetch("/get_threads", {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!response.ok) {
                throw new Error("Unable to retrieve threads.");
            }

            const data = await response.json();

            threadsContainer.innerHTML = "";

            if (!Array.isArray(data.threads)) {
                return;
            }

            data.threads.forEach(thread => {
                if (!thread.session_id) return;

                const button = document.createElement("button");

                button.type = "button";
                button.className = "chat-item-btn";

                button.textContent =
                    thread.title || "New conversation";

                if (thread.session_id === currentSessionId) {
                    button.classList.add("active");
                }

                button.addEventListener("click", () => {
                    loadThreadMessages(thread.session_id);
                });

                threadsContainer.appendChild(button);
            });

        } catch (error) {
            console.error("Failed to load threads:", error);
        }
    }


    // --------------------------------------------------
    // LOAD PREVIOUS CHAT HISTORY
    // --------------------------------------------------

    async function loadThreadMessages(sessionId) {
        if (isProcessing || isLoadingThread || !chatContainer) {
            return;
        }

        if (!sessionId) return;

        isLoadingThread = true;

        currentSessionId = sessionId;

        localStorage.setItem(
            "current_session_id",
            sessionId
        );

        chatContainer.innerHTML = "";

        try {
            const response = await fetch(
                `/get_thread_messages/${encodeURIComponent(sessionId)}`,
                {
                    method: "GET",
                    credentials: "same-origin",
                    headers: {
                        "Accept": "application/json"
                    }
                }
            );

            if (!response.ok) {
                throw new Error("Failed to retrieve chat history.");
            }

            const data = await response.json();

            if (!Array.isArray(data.messages) ||
                data.messages.length === 0) {

                const emptyNotice = document.createElement("div");

                emptyNotice.className = "message bot";
                emptyNotice.textContent =
                    "No messages saved in this thread yet.";

                chatContainer.appendChild(emptyNotice);

            } else {

                data.messages.forEach(message => {
                    if (message.user) {
                        renderUserBubble(message.user);
                    }

                    if (message.bot) {
                        renderBotBubble(message.bot);
                    }
                });
            }

            await loadSidebarThreads();

        } catch (error) {
            console.error("History loading error:", error);

            chatContainer.innerHTML = "";

            renderErrorBubble(
                "Failed to retrieve chat history. Please try again."
            );

        } finally {
            isLoadingThread = false;
        }
    }


    // --------------------------------------------------
    // SEND MESSAGE TO FLASK BACKEND
    // --------------------------------------------------

    async function sendMessage() {
        if (
            isProcessing ||
            isLoadingThread ||
            !inputField ||
            !chatContainer
        ) {
            return;
        }

        const message = inputField.value.trim();

        if (!message) return;

        lockUI();

        renderUserBubble(message);

        inputField.value = "";

        try {
            const response = await fetch("/chat", {
                method: "POST",

                credentials: "same-origin",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },

                body: JSON.stringify({
                    message: message,
                    session_id: currentSessionId
                })
            });

            let data;

            try {
                data = await response.json();
            } catch {
                throw new Error("Invalid server response.");
            }

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.reply ||
                    "The server could not process your request."
                );
            }

            if (data.session_id) {
                currentSessionId = data.session_id;

                localStorage.setItem(
                    "current_session_id",
                    data.session_id
                );
            }

            const replyText =
                data.reply || "No response received from ADISE.";

            // Render the complete response once.
            renderBotBubble(replyText);

            await loadSidebarThreads();

        } catch (error) {
            console.error("Chat request failed:", error);

            renderErrorBubble(
                error.message ||
                "Unable to communicate with the server."
            );

        } finally {
            unlockUI();
        }
    }


    // --------------------------------------------------
    // NEW CHAT
    // --------------------------------------------------

    if (newChatBtn) {
        newChatBtn.addEventListener("click", () => {

            if (isProcessing || isLoadingThread) return;

            currentSessionId = null;

            localStorage.removeItem("current_session_id");

            renderWelcomeMessage();

            loadSidebarThreads();
        });
    }


    // --------------------------------------------------
    // SEND BUTTON
    // --------------------------------------------------

    if (sendBtn) {
        sendBtn.addEventListener("click", sendMessage);
    }


    // --------------------------------------------------
    // ENTER KEY
    // --------------------------------------------------

    if (inputField) {
        inputField.addEventListener("keydown", event => {

            if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !isProcessing
            ) {
                event.preventDefault();
                sendMessage();
            }
        });
    }


    // --------------------------------------------------
    // INITIAL APPLICATION LOAD
    // --------------------------------------------------

    async function initializeApp() {
        await loadSidebarThreads();

        if (currentSessionId) {
            await loadThreadMessages(currentSessionId);
        }
    }

    initializeApp();

});
