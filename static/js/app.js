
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
    // SAFE URL VALIDATION
    // --------------------------------------------------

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

        } catch {
            return null;
        }
    }


    // --------------------------------------------------
    // SAFE MARKDOWN + KATEX
    // Normal Markdown links remain clickable.
    // --------------------------------------------------

    function renderFormattedContent(element, text) {
        const rawText = String(text ?? "");

        if (!window.marked || !window.DOMPurify) {
            element.textContent = rawText;
            return;
        }

        try {
            let html = window.marked.parse(rawText, {
                gfm: true,
                breaks: false
            });

            // Sanitize generated HTML.
            html = window.DOMPurify.sanitize(html, {
                USE_PROFILES: { html: true }
            });

            element.innerHTML = html;

            // Open normal Markdown links safely in a new tab.
            element.querySelectorAll("a").forEach(link => {
                const safeURL = getSafeSourceURL(
                    link.getAttribute("href")
                );

                if (!safeURL) {
                    link.removeAttribute("href");
                    return;
                }

                link.href = safeURL;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
            });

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
    // RENDER TAVILY SOURCES
    // Only shown when backend supplies valid sources.
    // --------------------------------------------------

    function renderSources(sources) {
        if (!chatContainer || !Array.isArray(sources)) {
            return;
        }

        const validSources = sources
            .map(source => {
                const safeURL = getSafeSourceURL(source.url);

                if (!safeURL) return null;

                let website = source.website;

                if (!website) {
                    try {
                        website = new URL(safeURL).hostname;
                    } catch {
                        website = "";
                    }
                }

                return {
                    title: String(
                        source.title || website || "Source"
                    ),
                    url: safeURL,
                    website: String(website || ""),
                    published_date: String(
                        source.published_date || ""
                    )
                };
            })
            .filter(Boolean);

        if (validSources.length === 0) {
            return;
        }

        const section = document.createElement("div");
        section.className = "sources-section";

        const heading = document.createElement("div");
        heading.className = "sources-heading";
        heading.textContent = "Sources";

        section.appendChild(heading);

        validSources.forEach(source => {
            const card = document.createElement("div");
            card.className = "source-card";

            const info = document.createElement("div");
            info.className = "source-info";

            const title = document.createElement("div");
            title.className = "source-title";
            title.textContent = source.title;

            const website = document.createElement("div");
            website.className = "source-website";
            website.textContent = source.website;

            info.appendChild(title);
            info.appendChild(website);

            if (source.published_date) {
                const date = document.createElement("div");
                date.className = "source-date";
                date.textContent = source.published_date;
                info.appendChild(date);
            }

            const openButton = document.createElement("a");

            openButton.className = "source-open-button";
            openButton.textContent = "Open Source";
            openButton.href = source.url;
            openButton.target = "_blank";
            openButton.rel = "noopener noreferrer";

            card.appendChild(info);
            card.appendChild(openButton);

            section.appendChild(card);
        });

        chatContainer.appendChild(section);
        chatContainer.scrollTop = chatContainer.scrollHeight;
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

                // Keep compatibility with existing sidebar CSS.
                button.className = "chat-item-btn thread-item";

                button.dataset.sessionId = thread.session_id;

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

            if (
                !Array.isArray(data.messages) ||
                data.messages.length === 0
            ) {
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

                        // Restore Tavily sources from saved history.
                        renderSources(message.sources);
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

            // Display the AI response.
            renderBotBubble(replyText);

            // Display Tavily sources only when available.
            renderSources(data.sources);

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
