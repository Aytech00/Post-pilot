# PostPilot - Application Flow Documentation

## Overview
PostPilot is an AI-powered social media automation platform that generates and publishes content automatically while maintaining your unique voice and style.

## Core Value Proposition
"AI-powered social media on autopilot" - Automate content creation and posting across multiple platforms using Claude AI.

---

## User Flow

### 1. Landing Page
**Route:** `/` (root)

**Purpose:** Introduce the product and guide users to setup

**Key Elements:**
- Hero section with product name and tagline
- Three-step value proposition cards
- CTA button to begin setup

**User Actions:**
- Click "Get Started" button → Navigate to `/setup`

---

## Three-Step Process

### Step 1: Setup Your Voice
**Icon:** Settings (⚙️)  
**Color Theme:** Blue

**What Users Do:**
- Define writing style and tone
- Specify topics of interest
- Connect social media accounts (X, LinkedIn)
- Set posting schedule preferences

**Technical Implementation:**
- `StyleGuideSetup` component handles this step
- User preferences stored for AI content generation

---

### Step 2: AI Generates Posts
**Icon:** Brain (🧠)  
**Color Theme:** Purple

**What Happens:**
- Claude AI analyzes user's style guide
- Generates content that matches user's voice
- Optimizes content for each platform (X vs LinkedIn)
- Creates engaging posts automatically

**Key Features:**
- Platform-specific optimization
- Voice consistency
- Content generation in background

---

### Step 3: Auto-Publishes
**Icon:** Send (📤)  
**Color Theme:** Green

**What Happens:**
- Posts published automatically on schedule
- Content goes live on connected platforms (X, LinkedIn)
- Engagement tracking
- Strategy refinement over time

**Analytics Features:**
- Track post performance
- Monitor engagement metrics
- Adjust strategy based on data

---

## Technical Architecture

### Components Used
```
LandingPage (Client Component)
├── Dialog (shadcn/ui)
│   └── StyleGuideSetup (Setup flow component)
├── Button (shadcn/ui)
└── Lucide Icons (Settings, Brain, Send)
```

### State Management
```typescript
const [showSetup, setShowSetup] = useState(false);
```
- Controls visibility of setup dialog/navigation

### Routing
- **Landing:** `/`
- **Setup Flow:** `/setup`
- Uses Next.js Link component for navigation

---

## User Journey Map

```
1. User lands on homepage
   ↓
2. Reads about three-step process
   ↓
3. Clicks "Get Started"
   ↓
4. Navigates to /setup
   ↓
5. Completes style guide setup
   ↓
6. AI begins generating content
   ↓
7. Posts auto-publish on schedule
   ↓
8. User monitors analytics
```

---

## Design System

### Colors
- **Primary:** `pilot-purple-primary`
- **Hover:** `pilot-purple-hover`
- **Accent Blue:** `blue-500/20` with `blue-400` icon
- **Accent Purple:** `purple-500/20` with `purple-400` icon
- **Accent Green:** `green-500/20` with `green-400` icon

### Typography
- Heading: `text-5xl font-bold`
- Subheading: `text-xl text-gray-400`
- Card Titles: `text-2xl font-semibold`
- Body: `text-gray-400 leading-relaxed`

### Layout
- Max width: `max-w-6xl`
- Responsive grid: 1 column mobile → 3 columns desktop
- Card styling: Backdrop blur, rounded corners, border on hover

---

## Future Enhancements
1. Dashboard for post management
2. Analytics page
3. Content calendar view
4. Multi-account management
5. Custom AI training on past successful posts
6. A/B testing capabilities
7. Hashtag suggestions
8. Best time to post recommendations

---

## Key Features Summary

| Feature | Description |
|---------|-------------|
| **Voice Consistency** | AI maintains your writing style across all posts |
| **Multi-Platform** | Supports X (Twitter) and LinkedIn |
| **Auto-Scheduling** | Set it and forget it posting |
| **AI-Powered** | Uses Claude AI for content generation |
| **Analytics** | Track engagement and refine strategy |
| **Customization** | Full control over topics and tone |