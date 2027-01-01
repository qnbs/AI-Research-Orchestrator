export const helpTranslations = {
  en: {
    // ── Help ──
    'help.title': 'Help & Documentation',
    'help.subtitle': 'Find answers and learn how to get the most out of the application.',
    'help.search.placeholder': 'Search documentation...',
    'help.search.results_label': 'Documentation search results',
    'help.scroll_top': 'Scroll to top',
    'help.tabs.guide': 'User Guide',
    'help.tabs.faq': 'FAQ & Shortcuts',
    'help.tabs.glossary': 'Glossary',
    'help.tabs.about': 'About',
    'help.empty.guide': 'No help topics match your search.',
    'help.empty.faq': 'No FAQs match your search.',
    'help.empty.glossary': 'No glossary terms match your search.',
    'help.empty.search': 'No documentation topics match your search.',
    'help.note.pro_tip_advanced': 'Pro-Tip: Advanced Topics',
    'help.note.author_disambiguation': 'What is Author Disambiguation?',
    'help.note.unique_articles': "What does 'Unique Articles' mean?",
    'help.note.back_up': 'Back Up Your Data',
    'help.guide.workflows.title': 'Understanding the Core Workflows',
    'help.guide.workflows.intro':
      'This app offers three distinct but interconnected paths for conducting research:',
    'help.guide.workflows.research.label': 'Quick research:',
    'help.guide.workflows.research.desc':
      'For quick, focused analysis of a specific question, abstract, or piece of text. It is perfect for exploring a single idea before committing to a full review.',
    'help.guide.workflows.orchestrator.label': 'Literature review:',
    'help.guide.workflows.orchestrator.desc':
      'For comprehensive literature reviews on a broad topic. This is your starting point for building out a new area of your knowledge base by analyzing many articles at once.',
    'help.guide.workflows.author.label': 'The Author Hub:',
    'help.guide.workflows.author.desc':
      'For deep dives into the work of a specific researcher. It helps you understand their impact, collaborations, and the evolution of their research focus over time.',
    'help.guide.workflows.keywords': 'workflow orchestrator research author hub core concept',
    'help.guide.orchestrator.title': 'Using Literature review',
    'help.guide.orchestrator.intro.start': 'The',
    'help.guide.orchestrator.intro.strong': 'Literature review',
    'help.guide.orchestrator.intro.end':
      'tab is where you conduct large-scale literature reviews. Here is how to fill out the form effectively:',
    'help.guide.orchestrator.topic.label': 'Primary Research Topic:',
    'help.guide.orchestrator.topic.start': 'Be as specific as possible. Instead of',
    'help.guide.orchestrator.topic.bad': 'coffee',
    'help.guide.orchestrator.topic.middle': ', try',
    'help.guide.orchestrator.topic.good':
      'the effects of caffeine on sleep quality in young adults',
    'help.guide.orchestrator.topic.end': '. This helps the pipeline focus the search.',
    'help.guide.orchestrator.date.label': 'Publication Date:',
    'help.guide.orchestrator.date.desc': 'Choose a timeframe relevant to your topic.',
    'help.guide.orchestrator.types.label': 'Article Types:',
    'help.guide.orchestrator.types.start': 'Select the types of evidence you trust most.',
    'help.guide.orchestrator.types.systematic': 'Systematic Reviews',
    'help.guide.orchestrator.types.and': 'and',
    'help.guide.orchestrator.types.meta': 'Meta-Analyses',
    'help.guide.orchestrator.types.end':
      'provide high-quality summaries and are considered strong forms of evidence.',
    'help.guide.orchestrator.focus.label': 'Synthesis Focus:',
    'help.guide.orchestrator.focus.desc':
      'This tells the AI what angle to take when summarizing the findings. Are you interested in a general overview, or specifically looking for gaps in the research?',
    'help.guide.orchestrator.config.label': 'Pipeline configuration:',
    'help.guide.orchestrator.config.desc':
      'The sliders control the scope. "Max Articles to Scan" is the initial pool of papers the AI will consider. "Top Articles to Synthesize" is the number of highest-ranked papers that will be used for the detailed report.',
    'help.guide.orchestrator.tip.start': 'Use boolean operators',
    'help.guide.orchestrator.tip.and': 'AND',
    'help.guide.orchestrator.tip.or': 'OR',
    'help.guide.orchestrator.tip.not': 'NOT',
    'help.guide.orchestrator.tip.middle': 'in your topic for more precise control, e.g.,',
    'help.guide.orchestrator.tip.example':
      '(intermittent fasting OR time-restricted eating) AND cognitive function NOT Alzheimer',
    'help.guide.orchestrator.tip.end': '.',
    'help.guide.orchestrator.after':
      'After you click "Start Research" in Literature review, a detailed report will appear. If you like the results, click "Save" to permanently store the articles in your Knowledge Base. You can also edit the report title before saving.',
    'help.guide.orchestrator.keywords':
      'research parameters topic date type synthesis focus start new report save',
    'help.guide.research.title': 'Using Quick research',
    'help.guide.research.intro.start': 'The',
    'help.guide.research.intro.strong': 'Quick research',
    'help.guide.research.intro.end': 'tab is for quick analysis. This tool is ideal for:',
    'help.guide.research.use.summary':
      "Getting a quick summary of a paper's abstract before you read it.",
    'help.guide.research.use.question': 'Asking a specific scientific question.',
    'help.guide.research.use.exploration':
      'Exploring a new topic to see if it is worth a full literature review.',
    'help.guide.research.analyze':
      'Simply paste your text or question into the box and click "Analyze". The pipeline can search related PubMed articles. Live web / news grounding is Gemini-only (Google Search tool); other providers and heuristic mode fall back to an honest local stub.',
    'help.guide.research.full_review':
      'If the results are promising, use the "Start Full Review on This Topic" button to seamlessly transfer the AI-synthesized topic to Literature review for a deeper dive.',
    'help.guide.research.keywords': 'assistant analyze summary key findings similar online',
    'help.guide.authors.title': 'Using the Author Hub',
    'help.guide.authors.intro.start': 'The',
    'help.guide.authors.intro.strong': 'Authors',
    'help.guide.authors.intro.end': "tab lets you analyze a researcher's body of work.",
    'help.guide.authors.search.label': 'Search or Suggest:',
    'help.guide.authors.search.desc':
      'You can either directly search for an author by name or ask the AI to suggest prominent researchers in a field of study (e.g., "mRNA vaccine technology").',
    'help.guide.authors.disambiguate.label': 'Disambiguate:',
    'help.guide.authors.disambiguate.desc':
      'The AI will search PubMed and may find multiple potential authors with similar names. It presents you with distinct profiles based on co-authors, affiliations, and research topics. Select the correct one to proceed.',
    'help.guide.authors.profile.label': 'View Profile:',
    'help.guide.authors.profile.desc':
      'Once confirmed, the app generates a complete profile, including an AI-written career summary, key research concepts, estimated metrics, and an interactive publication timeline.',
    'help.guide.authors.note':
      'This is a crucial step to ensure you are analyzing the correct person. Many researchers share common names. The AI groups publications into clusters that likely belong to a single individual to prevent mixing up their work.',
    'help.guide.authors.keywords': 'author hub profile career summary disambiguation disambiguate',
    'help.guide.knowledge.title': 'Mastering the Knowledge Base',
    'help.guide.knowledge.intro.start': 'Saved reports contribute their articles to your personal',
    'help.guide.knowledge.intro.strong': 'Knowledge Base',
    'help.guide.knowledge.intro.end':
      'This view consolidates all unique articles from all your reports into a single, powerful interface.',
    'help.guide.knowledge.search.label': 'Search & Filter:',
    'help.guide.knowledge.search.desc':
      'Use the extensive options on the left to narrow down hundreds of articles. You can filter by keywords from the text, report topics, your own custom tags, or show only open-access articles.',
    'help.guide.knowledge.manage.label': 'Manage Articles:',
    'help.guide.knowledge.manage.desc':
      'Select one or more articles via the checkboxes to perform bulk actions, such as deleting them or exporting citation data for your reference manager.',
    'help.guide.knowledge.details.label': 'Article Details:',
    'help.guide.knowledge.details.desc':
      'Click on any article title to open a side panel. Here, you can add custom tags, read the full summary, and use the "Discovery Tools" to find even more related articles or online discussions.',
    'help.guide.knowledge.note':
      'The Knowledge Base automatically de-duplicates articles. If two different reports find the same article (based on its PMID), it will only appear once in your Knowledge Base. The version with the highest relevance score is retained by default.',
    'help.guide.knowledge.keywords':
      'knowledge base library search filter manage delete export unique tags details',
    'help.guide.export.title': 'Exporting Your Data',
    'help.guide.export.intro.start':
      'You can export data from several places in the app, with all options configurable in the',
    'help.guide.export.settings': 'Settings → Export',
    'help.guide.export.intro.end': 'tab.',
    'help.guide.export.report.label': 'From a Report:',
    'help.guide.export.report.desc':
      'Export a single report as a PDF, its article data as a CSV, or just the AI Insights as a CSV.',
    'help.guide.export.kb.label': 'From the Knowledge Base:',
    'help.guide.export.kb.desc':
      'Select articles and export them as a summary PDF, a data-rich CSV, or a citation file.',
    'help.guide.export.pdf.label': 'PDF:',
    'help.guide.export.pdf.desc':
      'Creates a clean, summary report of the selected articles. Ideal for sharing.',
    'help.guide.export.csv.label': 'CSV:',
    'help.guide.export.csv.desc': 'Exports the raw data for spreadsheets or other analysis tools.',
    'help.guide.export.citations.label': 'Citations:',
    'help.guide.export.citations.start': 'Get files in',
    'help.guide.export.citations.bib': 'BibTeX (.bib)',
    'help.guide.export.citations.or': 'or',
    'help.guide.export.citations.ris': 'RIS (.ris)',
    'help.guide.export.citations.end':
      'format for reference managers like Zotero, Mendeley, or EndNote.',
    'help.guide.export.keywords': 'export pdf csv citations bibtex ris zotero mendeley data',
    'help.guide.navigation.title': 'General Features & Navigation',
    'help.guide.navigation.intro':
      'Several features are available throughout the app to enhance your workflow.',
    'help.guide.navigation.command.label': 'Command Palette:',
    'help.guide.navigation.command.start': 'Press',
    'help.guide.navigation.command.middle': '(or',
    'help.guide.navigation.command.end':
      'on Windows) to open a powerful search bar. From here, you can instantly navigate to any section, change the theme, or perform context-aware actions like saving a report. On a phone, open More and choose Search commands — there is no extra command-palette walkthrough (first-run onboarding is separate).',
    'help.guide.navigation.quick_add.label': 'Quick Add:',
    'help.guide.navigation.quick_add.desc':
      'Use the "Quick Add" button in the header to add a single article to your Knowledge Base using its PMID, DOI, or PubMed URL. The AI will analyze it and create a single-article report.',
    'help.guide.navigation.header.label': 'Header Navigation:',
    'help.guide.navigation.header.desc':
      'The main header provides quick access to all core workflows. The "More" dropdown contains secondary views like the Dashboard and History, which become active once you have saved your first report.',
    'help.guide.navigation.keywords': 'navigation command palette quick add header more',
    'help.faq.recovery.title': 'How can I recover from a blank page?',
    'help.faq.recovery.keywords': 'offline update reload service worker cache IndexedDB',
    'help.faq.recovery.steps':
      'Reconnect, save open work and hard reload. If the page stays blank, close other app tabs. In developer tools, unregister only this app’s service worker, then reopen the app online. If necessary, remove only Cache Storage entries you can identify as belonging to this app.',
    'help.faq.recovery.warning':
      'Keep IndexedDB intact. Clearing site data can erase reports, articles, settings and keys. Export and verify backups before any deliberate deletion. If you cannot back up your work, do not delete it.',
    'help.faq.privacy.title': 'Is my data private?',
    'help.faq.privacy.answer.label': 'Yes.',
    'help.faq.privacy.answer.start':
      "All data, including your research history, saved articles, and settings, is stored exclusively in your browser's",
    'help.faq.privacy.storage': 'IndexedDB',
    'help.faq.privacy.answer.end':
      'database. There is no app backend that stores your research. In live mode, prompts and article metadata go to the AI provider you configure, and search queries go to NCBI/Europe PMC. OpenRouter passes prompts on to the provider of the chosen model; by default the app allows only providers that do not collect them.',
    'help.faq.privacy.backup.start':
      'Because the data is stored locally, it can be lost if you clear your browser data. Use the export features in',
    'help.faq.privacy.backup.settings': 'Settings → Data Management & Privacy',
    'help.faq.privacy.backup.end': 'regularly to create JSON backups.',
    'help.faq.trust.title': "Can I fully trust the AI's output?",
    'help.faq.trust.answer.label': 'No.',
    'help.faq.trust.answer':
      'The AI is a powerful assistant, but it is not infallible. It can make mistakes, misinterpret data, or "hallucinate" information that sounds plausible but is incorrect. The content generated by the AI is for informational and discovery purposes only.',
    'help.faq.trust.verify':
      'Always verify critical information by reading the original source articles.',
    'help.faq.trust.review':
      'This application is a tool to accelerate research, not a substitute for scholarly review and critical evaluation.',
    'help.faq.pubmed.title': 'How does the app access PubMed?',
    'help.faq.pubmed.answer':
      'The application interacts directly with the public NCBI E-utilities API to search for and retrieve article data from PubMed. It acts as a client, sending requests from your browser to the NCBI servers. No intermediary server is involved.',
    'help.faq.cost.title': 'Will this cost me money to use?',
    'help.faq.cost.answer':
      "The application itself is free. You can use heuristic/offline mode without any API key, or connect a live provider such as Gemini, OpenAI, Anthropic, OpenRouter, or Ollama for higher-fidelity AI features. Live cloud providers may incur costs depending on your usage and the vendor's pricing.",
    'help.faq.cost.responsibility':
      'Monitor usage and billing in the dashboard for whichever provider you configure. OpenRouter also has free models with a daily limit; the app never switches from a free to a paid model by itself. Local heuristic mode and local Ollama endpoints do not create cloud API charges.',
    'help.faq.missing.title': "Why isn't an article I know exists showing up?",
    'help.faq.missing.intro': 'There could be several reasons:',
    'help.faq.missing.reason.query':
      'The AI search queries may not have been broad or specific enough to capture it.',
    'help.faq.missing.reason.filters':
      'The article might fall outside the specified date range or article type filters.',
    'help.faq.missing.reason.ranking':
      'The article abstract may not have contained enough relevant keywords for the AI to rank it highly, causing it to fall below your chosen "Top N" articles for synthesis.',
    'help.faq.missing.try':
      'Try broadening your research topic or adjusting the filters. You can also review the "Searches" in a report to see what was sent and how many results it had.',
    'help.faq.shortcuts.title': 'Keyboard Shortcuts',
    'help.faq.shortcuts.intro': 'Speed up your workflow with these keyboard shortcuts:',
    'help.faq.shortcuts.command_palette': 'Open Command Palette',
    'help.faq.shortcuts.submit': 'Submit Research Form',
    'help.faq.shortcuts.close': 'Close modal / panel / palette',
    'help.glossary.ai_persona.title': 'AI Persona',
    'help.glossary.ai_persona.desc':
      'A setting that guides the AI tone and style. For example, "Concise Expert" will produce shorter, more direct text than "Detailed Analyst". This is configured in the AI settings.',
    'help.glossary.author_disambiguation.title': 'Author Disambiguation',
    'help.glossary.author_disambiguation.desc':
      'The process by which the AI distinguishes between different researchers who may share the same name. It does this by analyzing co-authors, institutional affiliations, and publication topics to group articles into distinct profiles.',
    'help.glossary.bibtex_ris.title': 'BibTeX / RIS',
    'help.glossary.bibtex_ris.desc':
      'Standard file formats for bibliographic citations. Files with `.bib` (BibTeX) or `.ris` extensions can be imported into most reference management software like Zotero, Mendeley, or EndNote.',
    'help.glossary.knowledge_base.title': 'Knowledge Base',
    'help.glossary.knowledge_base.desc':
      'The central library within the app that stores all unique articles from all of your saved reports. It provides a de-duplicated, searchable, and filterable view of your entire research collection.',
    'help.glossary.pmid.title': 'PMID (PubMed ID)',
    'help.glossary.pmid.desc':
      'A unique numerical identifier assigned to each article in the PubMed database. It is the most reliable way to reference a specific paper.',
    'help.glossary.relevance.title': 'Relevance Score',
    'help.glossary.relevance.desc':
      'A 0–100 display score used to order articles. In live mode it is the provider’s estimated relevance. In heuristic mode it is a relative rank within the current result set (BM25+ and feature mix), not a calibrated probability.',
    'help.glossary.synthesis.title': 'Synthesis Focus',
    'help.glossary.literature_review.title': 'Literature review',
    'help.glossary.literature_review.desc':
      'The full pipeline: topic → PubMed and optional preprints → relevance ranking → cited synthesis. This is the primary job of the app.',
    'help.glossary.quick_research.title': 'Quick research',
    'help.glossary.quick_research.desc':
      'The rapid assistant: TL;DR, similar articles, and a focused look at one question or abstract. It is not the full literature-review pipeline.',
    'help.glossary.quick_research.keywords': 'quick research assistant tldr similar',
    'help.glossary.heuristic.title': 'Heuristic mode',
    'help.glossary.heuristic.desc':
      'A deterministic local engine (ranking, templates, extractive tools). It stays usable with no API key. It is not a live model and not a broken AI.',
    'help.glossary.heuristic.keywords': 'heuristic heuristics offline no key bm25',
    'help.glossary.live.title': 'Live mode',
    'help.glossary.live.desc':
      'Inference through the provider you configure. Prompts and article metadata leave the browser to that provider; PubMed and Europe PMC queries still go to NCBI/Europe PMC.',
    'help.glossary.live.keywords': 'live provider gemini openai anthropic openrouter ollama',
    'help.glossary.partial.title': 'Partial report',
    'help.glossary.partial.desc':
      'A cancelled or restored run. Completion stays partial, never done. Exports are watermarked, and report chat stays off until a complete run.',
    'help.glossary.partial.keywords': 'partial cancelled restored watermark chat',
    'help.glossary.demo.title': 'Educational demo',
    'help.glossary.demo.desc':
      'A synthetic practice corpus. The app never silently substitutes it for a failed live PubMed or Europe PMC retrieval.',
    'help.glossary.demo.keywords': 'demo educational corpus synthetic practice',
    'help.glossary.offline.title': 'Offline',
    'help.glossary.offline.desc':
      'Saved Knowledge Base articles and heuristic tools on already fetched reports stay usable. New PubMed or Europe PMC retrieval and live-provider calls need a network. A failed service-worker registration does not take live features down.',
    'help.glossary.offline.keywords': 'offline pwa service worker pubmed fetch already fetched',
    'help.glossary.web_grounding.title': 'Web grounding',
    'help.glossary.web_grounding.desc':
      'Native Google Search grounding is a Gemini capability. OpenAI, Anthropic, OpenRouter, Ollama, and heuristic mode do not run that tool; they fall back to a local stub that says live web search is unavailable.',
    'help.glossary.web_grounding.keywords': 'web grounding google search gemini only news',
    'help.glossary.synthesis.desc':
      'A setting in the Literature review form that directs the synthesis on what aspect of the research to focus on when writing its summary. For example, focusing on "Clinical Implications" will yield a different synthesis than "Gaps in Research".',
    'help.about.title': 'About AI Research Orchestrator',
    'help.about.description':
      'This application is a tool designed to accelerate the process of scientific literature review. It leverages generative AI to automate the tedious tasks of searching, filtering, and synthesizing information from the PubMed database.',
    'help.about.version.label': 'Version:',
    'help.about.principles.title': 'Core Principles',
    'help.about.principles.privacy.label': 'Privacy First:',
    'help.about.principles.privacy.desc':
      'Reports, history, and settings stay in your browser (IndexedDB). There is no app backend storing your research. In live mode, prompts and article metadata are sent to the AI provider you configure, and search queries go to NCBI/Europe PMC — see Settings and SECURITY.md.',
    'help.about.principles.assistant.label': 'AI as an Assistant:',
    'help.about.principles.assistant.desc':
      'The AI is a powerful tool, but it is meant to augment, not replace, human intelligence. Always critically evaluate its output.',
    'help.about.principles.traceability.label': 'Traceability:',
    'help.about.principles.traceability.desc':
      'Ranked insights and exports are corpus-validated where implemented; narrative synthesis is labeled corpus-supported or unverified narrative draft. Always verify against primary sources.',
    'help.about.disclaimer.title': 'Disclaimer',
    'help.about.disclaimer.desc':
      'This tool is for informational and research assistance purposes only. It is not a substitute for professional medical or scientific advice. The AI can make mistakes; always verify information from the primary source articles.',
    'help.about.license.title': 'License & Third-Party Notices',
    'help.about.license.software':
      'AI Research Orchestrator is licensed under the Apache License, Version 2.0 (Copyright 2024–2026 qnbs; prior releases through v0.4.7 remain available under their original MIT grant).',
    'help.about.license.third_party':
      'Distributed runtime dependencies are permissive and Apache-2.0 compatible (including Dexie.js Apache-2.0 NOTICE and self-hosted Google Workbox MIT modules). See LICENSE, NOTICE, and THIRD_PARTY_NOTICES.md in the repository.',
    'help.about.license.content_boundary':
      'Software licensing applies only to this application: retrieved PubMed/Europe PMC articles remain subject to their respective publishers and source terms, and AI provider prompts/outputs follow your configured provider terms.',
  },
  de: {
    // ── Help ──
    'help.title': 'Hilfe & Dokumentation',
    'help.subtitle': 'Finden Sie Antworten und erfahren Sie, wie Sie die Anwendung optimal nutzen.',
    'help.search.placeholder': 'Dokumentation durchsuchen...',
    'help.search.results_label': 'Suchergebnisse der Dokumentation',
    'help.scroll_top': 'Nach oben scrollen',
    'help.tabs.guide': 'Benutzerhandbuch',
    'help.tabs.faq': 'FAQ & Tastenkürzel',
    'help.tabs.glossary': 'Glossar',
    'help.tabs.about': 'Über',
    'help.empty.guide': 'Keine Hilfethemen passen zu Ihrer Suche.',
    'help.empty.faq': 'Keine FAQs passen zu Ihrer Suche.',
    'help.empty.glossary': 'Keine Glossarbegriffe passen zu Ihrer Suche.',
    'help.empty.search': 'Keine Dokumentationsthemen passen zu Ihrer Suche.',
    'help.note.pro_tip_advanced': 'Profi-Tipp: Erweiterte Themen',
    'help.note.author_disambiguation': 'Was ist Autorendisambiguierung?',
    'help.note.unique_articles': "Was bedeutet 'Eindeutige Artikel'?",
    'help.note.back_up': 'Sichern Sie Ihre Daten',
    'help.guide.workflows.title': 'Die zentralen Workflows verstehen',
    'help.guide.workflows.intro':
      'Diese App bietet drei unterschiedliche, aber miteinander verbundene Wege für die Recherche:',
    'help.guide.workflows.research.label': 'Schnellrecherche:',
    'help.guide.workflows.research.desc':
      'Für schnelle, fokussierte Analysen einer konkreten Frage, eines Abstracts oder eines Textabschnitts. Ideal, um eine einzelne Idee zu erkunden, bevor Sie eine vollständige Übersicht starten.',
    'help.guide.workflows.orchestrator.label': 'Literaturrecherche:',
    'help.guide.workflows.orchestrator.desc':
      'Für umfassende Literaturübersichten zu einem breiten Thema. Dies ist Ihr Ausgangspunkt, um einen neuen Bereich Ihrer Wissensdatenbank aufzubauen, indem viele Artikel auf einmal analysiert werden.',
    'help.guide.workflows.author.label': 'Der Autoren-Hub:',
    'help.guide.workflows.author.desc':
      'Für vertiefte Analysen der Arbeit eines bestimmten Forschers. Er hilft Ihnen, Wirkung, Kollaborationen und die Entwicklung des Forschungsschwerpunkts im Zeitverlauf zu verstehen.',
    'help.guide.workflows.keywords': 'workflow orchestrator recherche autoren hub konzept',
    'help.guide.orchestrator.title': 'Literaturrecherche verwenden',
    'help.guide.orchestrator.intro.start': 'Die',
    'help.guide.orchestrator.intro.strong': 'Literaturrecherche',
    'help.guide.orchestrator.intro.end':
      'Tab ist der Ort für groß angelegte Literaturübersichten. So füllen Sie das Formular wirkungsvoll aus:',
    'help.guide.orchestrator.topic.label': 'Primäres Forschungsthema:',
    'help.guide.orchestrator.topic.start': 'Seien Sie so spezifisch wie möglich. Statt',
    'help.guide.orchestrator.topic.bad': 'Kaffee',
    'help.guide.orchestrator.topic.middle': ', versuchen Sie',
    'help.guide.orchestrator.topic.good':
      'die Effekte von Koffein auf die Schlafqualität bei jungen Erwachsenen',
    'help.guide.orchestrator.topic.end': '. Das hilft der Pipeline, die Suche zu fokussieren.',
    'help.guide.orchestrator.date.label': 'Publikationsdatum:',
    'help.guide.orchestrator.date.desc': 'Wählen Sie einen Zeitraum, der zu Ihrem Thema passt.',
    'help.guide.orchestrator.types.label': 'Artikeltypen:',
    'help.guide.orchestrator.types.start':
      'Wählen Sie die Evidenztypen aus, denen Sie am meisten vertrauen.',
    'help.guide.orchestrator.types.systematic': 'Systematische Reviews',
    'help.guide.orchestrator.types.and': 'und',
    'help.guide.orchestrator.types.meta': 'Meta-Analysen',
    'help.guide.orchestrator.types.end':
      'liefern hochwertige Zusammenfassungen und gelten als starke Evidenzformen.',
    'help.guide.orchestrator.focus.label': 'Synthesefokus:',
    'help.guide.orchestrator.focus.desc':
      'Dies gibt der KI vor, welchen Blickwinkel sie beim Zusammenfassen der Ergebnisse einnehmen soll. Interessieren Sie sich für einen allgemeinen Überblick oder suchen Sie gezielt nach Forschungslücken?',
    'help.guide.orchestrator.config.label': 'Pipeline-Konfiguration:',
    'help.guide.orchestrator.config.desc':
      'Die Regler steuern den Umfang. "Max. zu scannende Artikel" ist der anfängliche Pool von Papers, den die KI berücksichtigt. "Top-Artikel für die Synthese" ist die Anzahl der höchstbewerteten Papers, die für den Detailbericht verwendet werden.',
    'help.guide.orchestrator.tip.start': 'Verwenden Sie boolesche Operatoren',
    'help.guide.orchestrator.tip.and': 'AND',
    'help.guide.orchestrator.tip.or': 'OR',
    'help.guide.orchestrator.tip.not': 'NOT',
    'help.guide.orchestrator.tip.middle': 'in Ihrem Thema für präzisere Kontrolle, z. B.',
    'help.guide.orchestrator.tip.example':
      '(intermittierendes Fasten OR zeitbeschränktes Essen) AND kognitive Funktion NOT Alzheimer',
    'help.guide.orchestrator.tip.end': '.',
    'help.guide.orchestrator.after':
      'Nachdem Sie in der Literaturrecherche auf "Recherche starten" klicken, erscheint ein detaillierter Bericht. Wenn Ihnen die Ergebnisse gefallen, klicken Sie auf "Speichern", um die Artikel dauerhaft in Ihrer Wissensdatenbank abzulegen. Sie können den Berichtstitel vor dem Speichern auch bearbeiten.',
    'help.guide.orchestrator.keywords':
      'recherche parameter thema datum typ synthese fokus starten neuer bericht speichern',
    'help.guide.research.title': 'Schnellrecherche verwenden',
    'help.guide.research.intro.start': 'Die',
    'help.guide.research.intro.strong': 'Schnellrecherche',
    'help.guide.research.intro.end':
      'Tab ist für schnelle Analysen gedacht. Dieses Werkzeug eignet sich ideal für:',
    'help.guide.research.use.summary':
      'Eine schnelle Zusammenfassung eines Paper-Abstracts, bevor Sie ihn lesen.',
    'help.guide.research.use.question': 'Eine konkrete wissenschaftliche Frage stellen.',
    'help.guide.research.use.exploration':
      'Ein neues Thema erkunden, um zu sehen, ob sich eine vollständige Literaturübersicht lohnt.',
    'help.guide.research.analyze':
      'Fügen Sie einfach Ihren Text oder Ihre Frage in das Feld ein und klicken Sie auf "Analysieren". Die Pipeline kann verwandte PubMed-Artikel suchen. Live-Web-/Nachrichten-Grounding ist nur bei Gemini (Google-Search-Tool); andere Anbieter und der Heuristikmodus fallen auf einen ehrlichen lokalen Stub zurück.',
    'help.guide.research.full_review':
      'Wenn die Ergebnisse vielversprechend sind, nutzen Sie die Schaltfläche "Vollständige Übersicht zu diesem Thema starten", um das KI-synthetisierte Thema nahtlos für eine tiefere Analyse an die Literaturrecherche zu übergeben.',
    'help.guide.research.keywords':
      'assistent analysieren zusammenfassung kernergebnisse ähnlich online',
    'help.guide.authors.title': 'Den Autoren-Hub verwenden',
    'help.guide.authors.intro.start': 'Der',
    'help.guide.authors.intro.strong': 'Autoren',
    'help.guide.authors.intro.end': 'Tab ermöglicht die Analyse des Gesamtwerks eines Forschers.',
    'help.guide.authors.search.label': 'Suchen oder Vorschlagen:',
    'help.guide.authors.search.desc':
      'Sie können direkt nach einem Autorennamen suchen oder die KI bitten, einflussreiche Forschende in einem Fachgebiet vorzuschlagen (z. B. "mRNA-Impfstofftechnologie").',
    'help.guide.authors.disambiguate.label': 'Disambiguieren:',
    'help.guide.authors.disambiguate.desc':
      'Die KI durchsucht PubMed und kann mehrere mögliche Autoren mit ähnlichen Namen finden. Sie zeigt unterschiedliche Profile auf Basis von Co-Autoren, Affiliationen und Forschungsthemen. Wählen Sie das richtige Profil aus, um fortzufahren.',
    'help.guide.authors.profile.label': 'Profil ansehen:',
    'help.guide.authors.profile.desc':
      'Nach der Bestätigung erzeugt die App ein vollständiges Profil, einschließlich KI-geschriebener Karrierezusammenfassung, zentraler Forschungskonzepte, geschätzter Metriken und interaktiver Publikations-Timeline.',
    'help.guide.authors.note':
      'Dies ist ein wichtiger Schritt, damit Sie die richtige Person analysieren. Viele Forschende teilen häufige Namen. Die KI gruppiert Publikationen in Cluster, die wahrscheinlich zu einer einzelnen Person gehören, um Verwechslungen zu vermeiden.',
    'help.guide.authors.keywords':
      'autoren hub profil karriere zusammenfassung disambiguierung disambiguieren',
    'help.guide.knowledge.title': 'Die Wissensdatenbank meistern',
    'help.guide.knowledge.intro.start':
      'Gespeicherte Berichte tragen ihre Artikel zu Ihrer persönlichen',
    'help.guide.knowledge.intro.strong': 'Wissensdatenbank',
    'help.guide.knowledge.intro.end':
      'bei. Diese Ansicht konsolidiert alle eindeutigen Artikel aus all Ihren Berichten in einer einzigen, leistungsfähigen Oberfläche.',
    'help.guide.knowledge.search.label': 'Suchen & Filtern:',
    'help.guide.knowledge.search.desc':
      'Nutzen Sie die umfangreichen Optionen links, um Hunderte von Artikeln einzugrenzen. Sie können nach Schlüsselwörtern aus dem Text, Berichtsthemen, eigenen Tags filtern oder nur Open-Access-Artikel anzeigen.',
    'help.guide.knowledge.manage.label': 'Artikel verwalten:',
    'help.guide.knowledge.manage.desc':
      'Wählen Sie einen oder mehrere Artikel per Checkbox aus, um Sammelaktionen auszuführen, etwa Löschen oder Export von Zitationsdaten für Ihren Literaturmanager.',
    'help.guide.knowledge.details.label': 'Artikeldetails:',
    'help.guide.knowledge.details.desc':
      'Klicken Sie auf einen Artikeltitel, um ein Seitenpanel zu öffnen. Dort können Sie eigene Tags hinzufügen, die vollständige Zusammenfassung lesen und die "Discovery Tools" nutzen, um weitere verwandte Artikel oder Online-Diskussionen zu finden.',
    'help.guide.knowledge.note':
      'Die Wissensdatenbank dedupliziert Artikel automatisch. Wenn zwei verschiedene Berichte denselben Artikel finden (basierend auf der PMID), erscheint er nur einmal in Ihrer Wissensdatenbank. Standardmäßig bleibt die Version mit dem höchsten Relevanzwert erhalten.',
    'help.guide.knowledge.keywords':
      'wissensdatenbank bibliothek suche filter verwalten löschen export eindeutig tags details',
    'help.guide.export.title': 'Ihre Daten exportieren',
    'help.guide.export.intro.start':
      'Sie können Daten an mehreren Stellen der App exportieren; alle Optionen sind im Tab',
    'help.guide.export.settings': 'Einstellungen → Export',
    'help.guide.export.intro.end': 'konfigurierbar.',
    'help.guide.export.report.label': 'Aus einem Bericht:',
    'help.guide.export.report.desc':
      'Exportieren Sie einen einzelnen Bericht als PDF, seine Artikeldaten als CSV oder nur die KI-Insights als CSV.',
    'help.guide.export.kb.label': 'Aus der Wissensdatenbank:',
    'help.guide.export.kb.desc':
      'Wählen Sie Artikel aus und exportieren Sie sie als Zusammenfassungs-PDF, datenreiche CSV oder Zitationsdatei.',
    'help.guide.export.pdf.label': 'PDF:',
    'help.guide.export.pdf.desc':
      'Erstellt einen übersichtlichen Zusammenfassungsbericht der ausgewählten Artikel. Ideal zum Teilen.',
    'help.guide.export.csv.label': 'CSV:',
    'help.guide.export.csv.desc':
      'Exportiert die Rohdaten für Tabellenkalkulationen oder andere Analysewerkzeuge.',
    'help.guide.export.citations.label': 'Zitationen:',
    'help.guide.export.citations.start': 'Erhalten Sie Dateien im Format',
    'help.guide.export.citations.bib': 'BibTeX (.bib)',
    'help.guide.export.citations.or': 'oder',
    'help.guide.export.citations.ris': 'RIS (.ris)',
    'help.guide.export.citations.end': 'für Literaturmanager wie Zotero, Mendeley oder EndNote.',
    'help.guide.export.keywords': 'export pdf csv zitationen bibtex ris zotero mendeley daten',
    'help.guide.navigation.title': 'Allgemeine Funktionen & Navigation',
    'help.guide.navigation.intro':
      'Mehrere Funktionen stehen in der gesamten App bereit, um Ihren Workflow zu verbessern.',
    'help.guide.navigation.command.label': 'Befehlspalette:',
    'help.guide.navigation.command.start': 'Drücken Sie',
    'help.guide.navigation.command.middle': '(oder',
    'help.guide.navigation.command.end':
      'unter Windows), um eine leistungsfähige Suchleiste zu öffnen. Von dort können Sie sofort zu jedem Bereich navigieren, das Design wechseln oder kontextbezogene Aktionen wie das Speichern eines Berichts ausführen. Am Telefon: Mehr → Befehle suchen — es gibt keine extra Befehlspaletten-Tour (das Erststart-Onboarding ist getrennt).',
    'help.guide.navigation.quick_add.label': 'Schnell-Hinzufügen:',
    'help.guide.navigation.quick_add.desc':
      'Nutzen Sie die Schaltfläche "Schnell-Hinzufügen" im Header, um einen einzelnen Artikel per PMID, DOI oder PubMed-URL zu Ihrer Wissensdatenbank hinzuzufügen. Die KI analysiert ihn und erstellt einen Einzelartikel-Bericht.',
    'help.guide.navigation.header.label': 'Header-Navigation:',
    'help.guide.navigation.header.desc':
      'Der Haupt-Header bietet schnellen Zugriff auf alle zentralen Workflows. Das Dropdown "Mehr" enthält sekundäre Ansichten wie Dashboard und Verlauf, die aktiv werden, sobald Sie Ihren ersten Bericht gespeichert haben.',
    'help.guide.navigation.keywords': 'navigation befehlspalette schnell hinzufügen header mehr',
    'help.faq.recovery.title': 'Was kann ich bei einer leeren Seite tun?',
    'help.faq.recovery.keywords': 'offline Update neu laden Service Worker Cache IndexedDB',
    'help.faq.recovery.steps':
      'Stellen Sie die Internetverbindung her, speichern Sie offene Arbeiten und laden Sie die Seite ohne Browser-Cache neu. Bleibt sie leer, schließen Sie andere App-Tabs. Melden Sie in den Entwicklertools nur den Service Worker dieser App ab und öffnen Sie die App wieder online. Entfernen Sie bei Bedarf nur Cache-Storage-Einträge, die eindeutig zu dieser App gehören.',
    'help.faq.recovery.warning':
      'Behalten Sie IndexedDB bei. Das Löschen von Websitedaten kann Berichte, Artikel, Einstellungen und Schlüssel entfernen. Exportieren und prüfen Sie vor einer bewussten Löschung Ihre Sicherungskopien. Ist keine Sicherung möglich, löschen Sie nichts.',
    'help.faq.privacy.title': 'Sind meine Daten privat?',
    'help.faq.privacy.answer.label': 'Ja.',
    'help.faq.privacy.answer.start':
      'Alle Daten, einschließlich Rechercheverlauf, gespeicherter Artikel und Einstellungen, werden ausschließlich in der Browser-Datenbank',
    'help.faq.privacy.storage': 'IndexedDB',
    'help.faq.privacy.answer.end':
      'gespeichert. Es gibt kein App-Backend, das Ihre Recherche speichert. Im Live-Modus gehen Prompts und Artikelmetadaten an den konfigurierten KI-Anbieter sowie Suchanfragen an NCBI/Europe PMC. OpenRouter gibt Prompts an den Anbieter des gewählten Modells weiter; standardmäßig erlaubt die App nur Anbieter, die sie nicht sammeln.',
    'help.faq.privacy.backup.start':
      'Da die Daten lokal gespeichert werden, können sie verloren gehen, wenn Sie Browserdaten löschen. Nutzen Sie regelmäßig die Exportfunktionen unter',
    'help.faq.privacy.backup.settings': 'Einstellungen → Datenverwaltung & Datenschutz',
    'help.faq.privacy.backup.end': 'regelmäßig, um JSON-Backups zu erstellen.',
    'help.faq.trust.title': 'Kann ich den KI-Ausgaben vollständig vertrauen?',
    'help.faq.trust.answer.label': 'Nein.',
    'help.faq.trust.answer':
      'Die KI ist ein leistungsfähiger Assistent, aber nicht unfehlbar. Sie kann Fehler machen, Daten falsch interpretieren oder Informationen "halluzinieren", die plausibel klingen, aber falsch sind. Von der KI erzeugte Inhalte dienen nur Informations- und Entdeckungszwecken.',
    'help.faq.trust.verify':
      'Prüfen Sie kritische Informationen immer durch Lesen der Originalartikel.',
    'help.faq.trust.review':
      'Diese Anwendung ist ein Werkzeug zur Beschleunigung der Recherche, kein Ersatz für wissenschaftliche Prüfung und kritische Bewertung.',
    'help.faq.pubmed.title': 'Wie greift die App auf PubMed zu?',
    'help.faq.pubmed.answer':
      'Die Anwendung interagiert direkt mit der öffentlichen NCBI-E-utilities-API, um Artikeldaten aus PubMed zu suchen und abzurufen. Sie agiert als Client und sendet Anfragen aus Ihrem Browser an die NCBI-Server. Es ist kein zwischengeschalteter Server beteiligt.',
    'help.faq.cost.title': 'Kostet mich die Nutzung Geld?',
    'help.faq.cost.answer':
      'Die Anwendung selbst ist kostenlos. Sie können den Heuristik-/Offline-Modus ohne API-Schlüssel nutzen oder einen Live-Anbieter wie Gemini, OpenAI, Anthropic, OpenRouter oder Ollama für hochwertigere KI-Funktionen verbinden. Live-Cloud-Anbieter können je nach Nutzung und Anbieterpreisen Kosten verursachen.',
    'help.faq.cost.responsibility':
      'Überwachen Sie Nutzung und Abrechnung im Dashboard des jeweils konfigurierten Anbieters. OpenRouter hat auch kostenlose Modelle mit Tageslimit; die App wechselt nie von selbst von einem kostenlosen zu einem kostenpflichtigen Modell. Lokaler Heuristik-Modus und lokale Ollama-Endpunkte verursachen keine Cloud-API-Kosten.',
    'help.faq.missing.title':
      'Warum erscheint ein Artikel nicht, von dem ich weiß, dass er existiert?',
    'help.faq.missing.intro': 'Dafür kann es mehrere Gründe geben:',
    'help.faq.missing.reason.query':
      'Die KI-Suchanfragen waren möglicherweise nicht breit oder spezifisch genug, um ihn zu erfassen.',
    'help.faq.missing.reason.filters':
      'Der Artikel liegt eventuell außerhalb des angegebenen Datumsbereichs oder der Artikeltyp-Filter.',
    'help.faq.missing.reason.ranking':
      'Der Abstract des Artikels enthielt möglicherweise nicht genug relevante Schlüsselwörter, damit die KI ihn hoch einstuft, sodass er unter Ihre gewählten "Top N" Artikel für die Synthese fiel.',
    'help.faq.missing.try':
      'Versuchen Sie, Ihr Forschungsthema zu erweitern oder die Filter anzupassen. Unter "Suchanfragen" im Bericht sehen Sie außerdem, was gesendet wurde und wie viele Treffer es gab.',
    'help.faq.shortcuts.title': 'Tastenkürzel',
    'help.faq.shortcuts.intro': 'Beschleunigen Sie Ihren Workflow mit diesen Tastenkürzeln:',
    'help.faq.shortcuts.command_palette': 'Befehlspalette öffnen',
    'help.faq.shortcuts.submit': 'Rechercheformular absenden',
    'help.faq.shortcuts.close': 'Modal / Panel / Palette schließen',
    'help.glossary.ai_persona.title': 'KI-Persona',
    'help.glossary.ai_persona.desc':
      'Eine Einstellung, die Ton und Stil der KI steuert. Zum Beispiel erzeugt "Prägnanter Experte" kürzere und direktere Texte als "Detaillierter Analyst". Dies wird in den KI-Einstellungen konfiguriert.',
    'help.glossary.author_disambiguation.title': 'Autorendisambiguierung',
    'help.glossary.author_disambiguation.desc':
      'Der Prozess, mit dem die KI zwischen unterschiedlichen Forschenden unterscheidet, die denselben Namen haben können. Sie analysiert Co-Autoren, institutionelle Zugehörigkeiten und Publikationsthemen, um Artikel in getrennte Profile zu gruppieren.',
    'help.glossary.bibtex_ris.title': 'BibTeX / RIS',
    'help.glossary.bibtex_ris.desc':
      'Standarddateiformate für bibliografische Zitationen. Dateien mit den Erweiterungen `.bib` (BibTeX) oder `.ris` können in die meisten Literaturverwaltungen wie Zotero, Mendeley oder EndNote importiert werden.',
    'help.glossary.knowledge_base.title': 'Wissensdatenbank',
    'help.glossary.knowledge_base.desc':
      'Die zentrale Bibliothek in der App, die alle eindeutigen Artikel aus all Ihren gespeicherten Berichten speichert. Sie bietet eine deduplizierte, durchsuchbare und filterbare Ansicht Ihrer gesamten Forschungssammlung.',
    'help.glossary.pmid.title': 'PMID (PubMed-ID)',
    'help.glossary.pmid.desc':
      'Eine eindeutige numerische Kennung, die jedem Artikel in der PubMed-Datenbank zugewiesen wird. Sie ist die zuverlässigste Art, ein bestimmtes Paper zu referenzieren.',
    'help.glossary.relevance.title': 'Relevanzwert',
    'help.glossary.relevance.desc':
      'Ein Anzeigewert von 0–100 zur Sortierung der Artikel. Im Live-Modus ist er die geschätzte Relevanz des Anbieters. Im Heuristik-Modus ist er ein relativer Rang innerhalb der aktuellen Treffermenge (BM25+ und Feature-Mix), keine kalibrierte Wahrscheinlichkeit.',
    'help.glossary.synthesis.title': 'Synthesefokus',
    'help.glossary.literature_review.title': 'Literaturrecherche',
    'help.glossary.literature_review.desc':
      'Die volle Pipeline: Thema → PubMed und optional Preprints → Relevanzranking → zitierte Synthese. Das ist die primäre Aufgabe der App.',
    'help.glossary.quick_research.title': 'Schnellrecherche',
    'help.glossary.quick_research.desc':
      'Der schnelle Assistent: TL;DR, ähnliche Artikel und ein gezielter Blick auf eine Frage oder ein Abstract. Das ist nicht die volle Literaturrecherche-Pipeline.',
    'help.glossary.quick_research.keywords': 'schnellrecherche assistent tldr ähnlich',
    'help.glossary.heuristic.title': 'Heuristikmodus',
    'help.glossary.heuristic.desc':
      'Eine deterministische lokale Engine (Ranking, Vorlagen, extraktive Werkzeuge). Sie bleibt ohne API-Schlüssel nutzbar. Sie ist kein Live-Modell und keine kaputte KI.',
    'help.glossary.heuristic.keywords': 'heuristik heuristikmodus offline kein schlüssel bm25',
    'help.glossary.live.title': 'Live-Modus',
    'help.glossary.live.desc':
      'Inferenz über den konfigurierten Anbieter. Prompts und Artikelmetadaten verlassen den Browser zu diesem Anbieter; PubMed- und Europe-PMC-Anfragen gehen weiterhin an NCBI/Europe PMC.',
    'help.glossary.live.keywords': 'live-modus anbieter gemini openai anthropic openrouter ollama',
    'help.glossary.partial.title': 'Teilbericht',
    'help.glossary.partial.desc':
      'Ein abgebrochener oder wiederhergestellter Lauf. Der Status bleibt unvollständig, niemals fertig. Exporte sind gekennzeichnet, und der Bericht-Chat bleibt aus, bis ein vollständiger Lauf vorliegt.',
    'help.glossary.partial.keywords':
      'teilbericht abgebrochen wiederhergestellt kennzeichnung chat',
    'help.glossary.demo.title': 'Bildungs-Demo',
    'help.glossary.demo.desc':
      'Ein synthetischer Übungskorpus. Die App ersetzt einen fehlgeschlagenen Live-Abruf von PubMed oder Europe PMC niemals stillschweigend durch diese Demo.',
    'help.glossary.demo.keywords': 'bildungs-demo übung korpus synthetisch praxis',
    'help.glossary.offline.title': 'Offline-Betrieb',
    'help.glossary.offline.desc':
      'Gespeicherte Wissensdatenbank-Artikel und Heuristik-Werkzeuge auf bereits abgerufenen Berichten bleiben nutzbar. Neue PubMed- oder Europe-PMC-Abfragen und Live-Anbieter brauchen ein Netzwerk. Eine fehlgeschlagene Service-Worker-Registrierung nimmt Live-Funktionen nicht vom Netz.',
    'help.glossary.offline.keywords': 'offline pwa service worker pubmed abruf bereits abgerufen',
    'help.glossary.web_grounding.title': 'Web-Grounding',
    'help.glossary.web_grounding.desc':
      'Natives Google-Search-Grounding ist eine Gemini-Fähigkeit. OpenAI, Anthropic, OpenRouter, Ollama und der Heuristikmodus führen dieses Werkzeug nicht aus; sie fallen auf einen lokalen Stub zurück, der sagt, dass Live-Websuche nicht verfügbar ist.',
    'help.glossary.web_grounding.keywords': 'web-grounding google suche nur gemini nachrichten',
    'help.glossary.synthesis.desc':
      'Eine Einstellung im Formular Literaturrecherche, die vorgibt, auf welchen Aspekt sich die Synthese beim Schreiben der Zusammenfassung konzentrieren soll. Ein Fokus auf "Klinische Implikationen" erzeugt beispielsweise eine andere Synthese als "Forschungslücken".',
    'help.about.title': 'Über AI Research Orchestrator',
    'help.about.description':
      'Diese Anwendung ist ein Werkzeug, das den Prozess wissenschaftlicher Literaturrecherche beschleunigen soll. Sie nutzt generative KI, um aufwendige Aufgaben wie Suchen, Filtern und Synthetisieren von Informationen aus der PubMed-Datenbank zu automatisieren.',
    'help.about.version.label': 'Version:',
    'help.about.principles.title': 'Grundprinzipien',
    'help.about.principles.privacy.label': 'Datenschutz zuerst:',
    'help.about.principles.privacy.desc':
      'Berichte, Historie und Einstellungen bleiben in Ihrem Browser (IndexedDB). Es gibt kein App-Backend, das Ihre Recherche speichert. Im Live-Modus gehen Prompts und Artikelmetadaten an den konfigurierten KI-Anbieter sowie Suchanfragen an NCBI/Europe PMC — siehe Einstellungen und SECURITY.md.',
    'help.about.principles.assistant.label': 'KI als Assistent:',
    'help.about.principles.assistant.desc':
      'Die KI ist ein leistungsfähiges Werkzeug, soll menschliche Intelligenz aber ergänzen, nicht ersetzen. Bewerten Sie ihre Ausgaben immer kritisch.',
    'help.about.principles.traceability.label': 'Nachvollziehbarkeit:',
    'help.about.principles.traceability.desc':
      'Gerankte Insights und Exporte sind korpusvalidiert, wo umgesetzt; narrative Synthese wird als corpus-supported oder unverified narrative draft gekennzeichnet. Prüfen Sie immer die Primärquellen.',
    'help.about.disclaimer.title': 'Haftungsausschluss',
    'help.about.disclaimer.desc':
      'Dieses Werkzeug dient nur Informations- und Rechercheunterstützungszwecken. Es ist kein Ersatz für professionelle medizinische oder wissenschaftliche Beratung. Die KI kann Fehler machen; überprüfen Sie Informationen immer anhand der primären Quellenartikel.',
    'help.about.license.title': 'Lizenz & Hinweise zu Drittanbietern',
    'help.about.license.software':
      'AI Research Orchestrator steht unter der Apache-Lizenz, Version 2.0 (Copyright 2024–2026 qnbs; frühere Releases bis v0.4.7 bleiben unter ihrer ursprünglichen MIT-Lizenz verfügbar).',
    'help.about.license.third_party':
      'Alle verteilten Laufzeitabhängigkeiten sind permissiv und Apache-2.0-kompatibel (einschließlich Dexie.js Apache-2.0 NOTICE und lokal gehosteter Google-Workbox-MIT-Module). Details in LICENSE, NOTICE und THIRD_PARTY_NOTICES.md im Repository.',
    'help.about.license.content_boundary':
      'Die Softwarelizenz gilt ausschließlich für diese Anwendung: Abgerufene PubMed-/Europe-PMC-Artikel unterliegen den jeweiligen Verlags- und Quellbedingungen; KI-Prompts und -Ausgaben unterliegen den Bedingungen Ihres konfigurierten Anbieters.',
  },
} as const;

export type HelpTranslationKey = keyof typeof helpTranslations.en;
