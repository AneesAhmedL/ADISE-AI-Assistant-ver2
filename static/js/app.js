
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
    // SMART AUTO-SCROLL
    // --------------------------------------------------

    let autoScrollEnabled = true;

    function isNearBottom() {
        if (!chatContainer) return true;

        return (
            chatContainer.scrollHeight -
            chatContainer.scrollTop -
            chatContainer.clientHeight
        ) < 100;
    }

    function scrollToBottom(force = false) {
        if (!chatContainer) return;

        if (force) {
            autoScrollEnabled = true;
        }

        if (autoScrollEnabled) {
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }
    }

    if (chatContainer) {
        chatContainer.addEventListener("scroll", () => {
            autoScrollEnabled = isNearBottom();
        });
    }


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
    // DATE FORMATTING
    // --------------------------------------------------

    function formatPublishedDate(value) {
        if (!value) return "";

        const rawDate = String(value).trim();

        if (!rawDate) return "";

        const dateOnlyMatch = rawDate.match(
            /^(\d{4})-(\d{2})-(\d{2})$/
        );

        let date;

        if (dateOnlyMatch) {
            const year = Number(dateOnlyMatch[1]);
            const month = Number(dateOnlyMatch[2]) - 1;
            const day = Number(dateOnlyMatch[3]);

            date = new Date(year, month, day);

            if (
                date.getFullYear() !== year ||
                date.getMonth() !== month ||
                date.getDate() !== day
            ) {
                return rawDate;
            }
        } else {
            date = new Date(rawDate);
        }

        if (Number.isNaN(date.getTime())) {
            return rawDate;
        }

        return new Intl.DateTimeFormat("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }).format(date);
    }


    // --------------------------------------------------
    // SAFE MARKDOWN + KATEX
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

            html = window.DOMPurify.sanitize(html, {
                USE_PROFILES: { html: true }
            });

            element.innerHTML = html;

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
    // RENDER COLLAPSIBLE TAVILY SOURCES
    // --------------------------------------------------

    function renderSources(sources, parentElement = chatContainer) {
        if (
            !parentElement ||
            !Array.isArray(sources) ||
            sources.length === 0
        ) {
            return;
        }

        const validSources = sources
            .map(source => {
                if (!source || typeof source !== "object") {
                    return null;
                }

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
                    published_date: formatPublishedDate(
                        source.published_date
                    )
                };
            })
            .filter(Boolean);

        if (validSources.length === 0) return;

        const section = document.createElement("section");
        section.className = "sources-section";

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "sources-toggle";
        toggle.setAttribute("aria-expanded", "false");

        const label = document.createElement("span");
        label.className = "sources-toggle-label";
        label.textContent = `Sources (${validSources.length})`;

        const chevron = document.createElement("span");
        chevron.className = "sources-chevron";
        chevron.textContent = "âŒ„";
        chevron.setAttribute("aria-hidden", "true");

        toggle.appendChild(label);
        toggle.appendChild(chevron);

        const list = document.createElement("div");
        list.className = "sources-list";
        list.hidden = true;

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
            openButton.textContent = "Open Source â†—";
            openButton.href = source.url;
            openButton.target = "_blank";
            openButton.rel = "noopener noreferrer";

            card.appendChild(info);
            card.appendChild(openButton);

            list.appendChild(card);
        });

        toggle.addEventListener("click", () => {
            const isExpanded =
                toggle.getAttribute("aria-expanded") === "true";

            const shouldExpand = !isExpanded;

            toggle.setAttribute(
                "aria-expanded",
                String(shouldExpand)
            );

            list.hidden = !shouldExpand;
        });

        section.appendChild(toggle);
        section.appendChild(list);

        parentElement.appendChild(section);

        scrollToBottom();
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

        scrollToBottom(true);
    }


    function createStreamingBotBubble() {
        if (!chatContainer) return null;

        const botBubble = document.createElement("div");
        botBubble.className = "message bot";

        chatContainer.appendChild(botBubble);

        scrollToBottom();

        return botBubble;
    }


    function renderBotBubble(text) {
        if (!chatContainer) return null;

        const botBubble = document.createElement("div");
        botBubble.className = "message bot";

        renderFormattedContent(botBubble, text);

        chatContainer.appendChild(botBubble);

        scrollToBottom(true);

        return botBubble;
    }


    function renderErrorBubble(text) {
        if (!chatContainer) return;

        const errorBubble = document.createElement("div");
        errorBubble.className = "message bot error";
        errorBubble.textContent = String(text);

        chatContainer.appendChild(errorBubble);

        scrollToBottom();
    }


    function renderWelcomeMessage() {
        if (!chatContainer) return;

        chatContainer.innerHTML = "";

        autoScrollEnabled = true;

        const welcome = document.createElement("div");
        welcome.className = "message bot";

        welcome.textContent =
            "Welcome to ADISE Chatbot! Ask ADISE anything you want to know.";

        chatContainer.appendChild(welcome);

        scrollToBottom(true);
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

            if (!Array.isArray(data.threads)) return;

            data.threads.forEach(thread => {
                if (!thread.session_id) return;

                const button = document.createElement("button");

                button.type = "button";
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

        localStorage.setItem("current_session_id", sessionId);

        chatContainer.innerHTML = "";
        autoScrollEnabled = true;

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
                        const botBubble = renderBotBubble(message.bot);

                        if (botBubble) {
                            renderSources(message.sources, botBubble);
                        }
                    }
                });
            }

            scrollToBottom(true);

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
    // READ STREAMING NDJSON RESPONSE
    // --------------------------------------------------

    async function readStreamingResponse(response) {
        if (!response.ok) {
            let errorData = {};

            try {
                errorData = await response.json();
            } catch {
                // Response was not JSON.
            }

            throw new Error(
                errorData.error ||
                errorData.reply ||
                "The server could not process your request."
            );
        }

        if (!response.body) {
            throw new Error(
                "Streaming is not supported by this browser."
            );
        }

        const reader = response.body.getReader();

        const decoder = new TextDecoder("utf-8", {
            fatal: false
        });

        let buffer = "";
        let fullReply = "";
        let displayedReply = "";
        let sources = [];
        let botBubble = null;
        let receivedMeta = false;
        let completed = false;
        let streamError = null;

        // Word-by-word typing queue
        let typingQueue = [];
        let typingTimer = null;
        let typingResolver = null;

        function enqueueTyping(text) {
            const parts = text.split(/(\s+)/).filter(Boolean);

            typingQueue.push(...parts);

            pumpTyping();
        }

        function pumpTyping() {
            if (typingTimer !== null) return;

            typingTimer = setTimeout(() => {
                typingTimer = null;

                if (typingQueue.length === 0) {
                    if (typingResolver) {
                        const resolve = typingResolver;
                        typingResolver = null;
                        resolve();
                    }
                    return;
                }

                // Display more words if the queue is growing.
                const count = typingQueue.length > 100
                    ? 5
                    : typingQueue.length > 30
                        ? 3
                        : 1;

                for (
                    let i = 0;
                    i < count && typingQueue.length;
                    i++
                ) {
                    displayedReply += typingQueue.shift();
                }

                if (!botBubble) {
                    botBubble = createStreamingBotBubble();
                }

                if (botBubble) {
                    renderFormattedContent(
                        botBubble,
                        displayedReply
                    );

                    scrollToBottom();
                }

                pumpTyping();

            }, 30);
        }

        function waitForTyping() {
            if (
                typingQueue.length === 0 &&
                typingTimer === null
            ) {
                return Promise.resolve();
            }

            return new Promise(resolve => {
                typingResolver = resolve;
                pumpTyping();
            });
        }


        // --------------------------------------------------
        // PROCESS STREAM EVENTS
        // --------------------------------------------------

        function processEvent(line) {
            if (!line.trim()) return;

            let event;

            try {
                event = JSON.parse(line);
            } catch (error) {
                console.error("Invalid streaming event:", line);
                return;
            }

            switch (event.type) {
                case "meta":

                    receivedMeta = true;

                    if (event.session_id) {
                        currentSessionId = event.session_id;

                        localStorage.setItem(
                            "current_session_id",
                            event.session_id
                        );
                    }

                    sources = Array.isArray(event.sources)
                        ? event.sources
                        : [];

                    break;


                case "delta":

                    if (typeof event.content === "string") {
                        fullReply += event.content;

                        if (!botBubble) {
                            botBubble = createStreamingBotBubble();
                        }

                        enqueueTyping(event.content);
                    }

                    break;


                case "done":

                    completed = true;

                    if (event.session_id) {
                        currentSessionId = event.session_id;

                        localStorage.setItem(
                            "current_session_id",
                            event.session_id
                        );
                    }

                    break;


                case "error":

                    streamError = event.message ||
                        "An error occurred while generating the response.";

                    break;
            }
        }


        // --------------------------------------------------
        // READ STREAM
        // --------------------------------------------------

        try {
            while (true) {
                const { value, done } = await reader.read();

                if (done) {
                    break;
                }

                buffer += decoder.decode(value, {
                    stream: true
                });

                const lines = buffer.split("\n");

                // Keep incomplete NDJSON line.
                buffer = lines.pop() || "";

                for (const line of lines) {
                    processEvent(line);
                }
            }

            // Flush remaining UTF-8 bytes.
            buffer += decoder.decode();

            if (buffer.trim()) {
                processEvent(buffer);
            }

        } finally {
            reader.releaseLock();
        }


        // Wait for the typing queue to finish.
        await waitForTyping();


        // --------------------------------------------------
        // FINAL RESPONSE
        // --------------------------------------------------

        if (!receivedMeta) {
            throw new Error(
                "The server did not send valid streaming metadata."
            );
        }

        if (fullReply.trim()) {
            if (botBubble) {
                // Render the complete final Markdown.
                renderFormattedContent(botBubble, fullReply);

                renderSources(sources, botBubble);

                scrollToBottom();
            }

        } else if (streamError) {
            renderErrorBubble(streamError);

        } else {
            renderErrorBubble(
                "No response received from ADISE."
            );
        }

        if (streamError && fullReply.trim()) {
            renderErrorBubble(streamError);
        }

        if (!completed && !streamError && !fullReply.trim()) {
            throw new Error(
                "The streaming connection ended unexpectedly."
            );
        }

        return fullReply;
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
                    "Accept": "application/x-ndjson, application/json"
                },

                body: JSON.stringify({
                    message: message,
                    session_id: currentSessionId
                })
            });

            await readStreamingResponse(response);

            await loadSidebarThreads();

        } catch (error) {
            console.error("Chat streaming error:", error);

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