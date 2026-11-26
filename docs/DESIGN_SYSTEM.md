# Design system

EduJournal uses a system font stack led by San Francisco on macOS and system fallbacks for Cyrillic and Latin. Headings use tighter tracking, while tables and metric values use tabular numbers. The quiet neutral shell gives academic content and primary actions room to stand out.

`app/assets/css/design-tokens.css` defines page and surface colors, separators, semantic states, shadows and focus. Light surfaces use white on #F5F5F7. Dark surfaces use #1C1C1E on #101114. The palette distinguishes bright accents from filled action colors used behind white labels.

The shared shell provides role-aware links and a keyboard-accessible command dialog. Tables preserve semantic rows and columns in horizontally scrollable containers. Loading states use skeletons and accessible status text. Native command and inbox dialogs provide modal focus handling, Escape dismissal and backdrop interaction. Short page and dialog transitions respect reduced motion.
