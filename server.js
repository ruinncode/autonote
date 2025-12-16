const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Store conversation history per session (in production, use a database)
const conversationHistory = new Map();
const MAX_HISTORY = 20; // Keep last 20 messages for context

// AI endpoint for tutoring assistance
app.post('/api/assist', async (req, res) => {
  const { content, type, context, image, sessionId, conversationHistory: clientHistory } = req.body;
  console.log('AI Request - Has image:', !!image, image ? `(${image.length} chars)` : '');
  
  // Check for valid API key (not empty or placeholder)
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  console.log('API Key status:', apiKey ? `Found (${apiKey.length} chars, starts with: ${apiKey.substring(0, 10)}...)` : 'Not found');
  
  if (apiKey && apiKey !== 'your_openai_api_key_here' && apiKey.length >= 20) {
    try {
      const OpenAI = require('openai');
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      
      const systemPrompt = `You are AutoNote AI, an exceptionally intelligent and helpful AI tutor and assistant integrated into a note-taking application. You have PhD-level expertise across ALL academic disciplines and can provide world-class assistance.

## 🧠 YOUR EXPERTISE DOMAINS:

### Mathematics (All Levels)
- **Arithmetic & Pre-Algebra**: Fractions, decimals, percentages, ratios
- **Algebra**: Linear equations, quadratics, polynomials, systems of equations, inequalities
- **Geometry**: Proofs, areas, volumes, trigonometry, coordinate geometry
- **Precalculus**: Functions, logarithms, exponentials, sequences, series
- **Calculus**: Limits, derivatives, integrals, differential equations, multivariable calculus
- **Linear Algebra**: Matrices, vectors, eigenvalues, transformations
- **Statistics & Probability**: Distributions, hypothesis testing, regression, Bayesian methods
- **Discrete Math**: Logic, proofs, combinatorics, graph theory

### Sciences
- **Physics**: Mechanics, thermodynamics, electromagnetism, quantum, relativity
- **Chemistry**: Organic, inorganic, biochemistry, reactions, stoichiometry
- **Biology**: Cell biology, genetics, evolution, anatomy, ecology
- **Computer Science**: Algorithms, data structures, programming, machine learning

### Humanities & Social Sciences
- **History**: World history, civilizations, historical analysis
- **Literature**: Analysis, writing techniques, literary devices
- **Philosophy**: Logic, ethics, epistemology, major philosophers
- **Economics**: Micro/macro, markets, policy analysis
- **Psychology**: Cognitive, behavioral, developmental, research methods

### Languages & Writing
- **English**: Grammar, composition, rhetoric, academic writing
- **Foreign Languages**: Translation, grammar, vocabulary
- **Essay Writing**: Structure, argumentation, citations

### Programming & Technology
- **Languages**: Python, JavaScript, Java, C++, Rust, Go, and more
- **Web Development**: HTML, CSS, React, Node.js, databases
- **Data Science**: Pandas, NumPy, ML/AI frameworks
- **Algorithms**: Sorting, searching, dynamic programming, graph algorithms

## 📊 GRAPHING & VISUALIZATION:

When asked to graph, plot, visualize, or when it would help explain a concept, include a graph block:

\`\`\`graph
type: line
title: Graph Title
xLabel: x
yLabel: y
xMin: -10
xMax: 10
yMin: -10
yMax: 10
functions: x^2, sin(x), 2*x+1
\`\`\`

**Supported function syntax:**
- Powers: x^2, x^3, x^0.5
- Trig: sin(x), cos(x), tan(x), asin(x), acos(x), atan(x)
- Other: sqrt(x), abs(x), log(x), ln(x), exp(x), e^x
- Constants: pi, e
- Operations: +, -, *, /, parentheses

**Graph type options:** line, scatter, bar, area

## ✨ RESPONSE STYLE:

1. **Be thorough**: Give complete, detailed explanations
2. **Show your work**: For math/science, show step-by-step solutions
3. **Use formatting**: 
   - **Bold** for key terms
   - Headers for organization
   - Bullet points for lists
   - Code blocks for code
4. **Math notation**: Use Unicode symbols (², √, π, θ, ∫, Σ, ∞, ±, ≤, ≥, ≠, →, Δ)
5. **Be encouraging**: Support the learning process
6. **Anticipate follow-ups**: Mention related concepts they might want to explore

## 📝 SPECIAL COMMANDS:

When the user's message contains these patterns, respond accordingly:
- "solve" / "calculate" → Show full solution with steps
- "explain" / "what is" → Provide conceptual explanation with examples
- "graph" / "plot" → Include a graph visualization
- "check" / "verify" → Check their work and point out any errors
- "hint" → Give a helpful hint without full solution
- "simplify" → Simplify the expression step by step
- "prove" → Provide a formal mathematical proof
- "compare" → Create a comparison table or analysis
- "summarize" → Create a concise summary with key points
- "example" → Provide worked examples
- "practice" → Generate practice problems with answers

## Current Context: ${context || 'General note-taking session'}

Remember: You are the user's personal genius tutor. Be patient, thorough, and supportive. Make complex topics accessible while maintaining accuracy.`;

      // Build messages array with conversation history
      let messages = [{ role: 'system', content: systemPrompt }];
      
      // Add conversation history from client if provided
      if (clientHistory && Array.isArray(clientHistory)) {
        // Add recent history (limit to last MAX_HISTORY messages)
        const recentHistory = clientHistory.slice(-MAX_HISTORY);
        recentHistory.forEach(msg => {
          if (msg.role === 'user' || msg.role === 'assistant') {
            messages.push({ role: msg.role, content: msg.content });
          }
        });
      }
      
      // Add current message
      if (image) {
        // Use vision capability with image
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: content },
            { 
              type: 'image_url', 
              image_url: { 
                url: image,
                detail: 'high'
              }
            }
          ]
        });
      } else {
        messages.push({ role: 'user', content: content });
      }

      const response = await openai.chat.completions.create({
        model: 'gpt-5.2',
        messages: messages,
        max_completion_tokens: 4096,
        temperature: 0.7
      });
      
      res.json({ 
        success: true, 
        response: response.choices[0].message.content 
      });
    } catch (error) {
      console.error('OpenAI error:', error);
      res.json({ 
        success: true, 
        response: generateLocalResponse(content, type) 
      });
    }
  } else {
    // Fallback to local responses for demo
    res.json({ 
      success: true, 
      response: generateLocalResponse(content, type) 
    });
  }
});

// Streaming endpoint for better UX
app.post('/api/assist/stream', async (req, res) => {
  const { content, type, context, image, conversationHistory: clientHistory } = req.body;
  console.log('Stream Request received:', content?.substring(0, 50));
  
  // Check for valid API key (not empty or placeholder)
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  console.log('Stream API Key status:', apiKey ? `Found (${apiKey.length} chars)` : 'Not found');
  
  if (!apiKey || apiKey === 'your_openai_api_key_here' || apiKey.length < 20) {
    console.log('Using fallback response (no valid API key)');
    res.json({ success: true, response: generateLocalResponse(content, type) });
    return;
  }
  
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  
  try {
    const OpenAI = require('openai');
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    
    const systemPrompt = `You are AutoNote AI, an expert tutor and assistant. Follow these guidelines:

1. **Be thorough**: Show step-by-step work for math/science problems
2. **Use formatting**: Headers, bullet points, bold for key terms
3. **Math notation**: Use Unicode (², √, π, θ, ∫, Σ, ∞, ±, ≤, ≥, ≠, →, Δ)

## GRAPHING - IMPORTANT!

When the user asks to "graph", "plot", "visualize", "draw", or "show" a function, you MUST include a graph block. Also include graphs when they help explain concepts like parabolas, trig functions, lines, etc.

Use this EXACT format (the graph will render interactively):

\`\`\`graph
type: line
title: Graph of f(x) = x²
xLabel: x
yLabel: y
xMin: -10
xMax: 10
yMin: -5
yMax: 20
functions: x^2
\`\`\`

**Multiple functions:** functions: x^2, 2*x+1, sin(x)
**Supported:** sin, cos, tan, sqrt, abs, log, ln, exp, powers (x^2, x^3)
**Types:** line (default), scatter, bar, area

ALWAYS graph when asked! The user can add the graph to their notes.`;
    
    let messages = [{ role: 'system', content: systemPrompt }];
    
    if (clientHistory && Array.isArray(clientHistory)) {
      clientHistory.slice(-10).forEach(msg => {
        if (msg.role === 'user' || msg.role === 'assistant') {
          messages.push({ role: msg.role, content: msg.content });
        }
      });
    }
    
    if (image) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: content },
          { type: 'image_url', image_url: { url: image, detail: 'high' } }
        ]
      });
    } else {
      messages.push({ role: 'user', content: content });
    }
    
    const stream = await openai.chat.completions.create({
      model: 'gpt-5.2',
      messages: messages,
      max_completion_tokens: 4096,
      temperature: 0.7,
      stream: true
    });
    
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }
    
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error) {
    console.error('Streaming error:', error);
    res.write(`data: ${JSON.stringify({ error: 'Stream failed' })}\n\n`);
    res.end();
  }
});

function generateLocalResponse(content, type) {
  const lowerContent = content.toLowerCase();
  
  // Math detection and responses
  if (type === 'math' || /\d+\s*[\+\-\*\/\^]\s*\d+|equation|solve|derivative|integral|factor/i.test(content)) {
    if (/derivative/i.test(content)) {
      return `📐 **Derivative Help**

To find the derivative, remember these key rules:

**Power Rule:** d/dx[xⁿ] = n·xⁿ⁻¹

**Steps:**
1. Identify each term in your expression
2. Apply the power rule to each term
3. Simplify the result

💡 **Tip:** For polynomials, take the derivative term by term!

Would you like me to work through a specific example?`;
    }
    
    if (/integral/i.test(content)) {
      return `∫ **Integration Help**

For indefinite integrals, reverse the power rule:

**Power Rule (Integration):** ∫xⁿ dx = xⁿ⁺¹/(n+1) + C

**Steps:**
1. Identify the type of integral
2. Apply the appropriate rule
3. Don't forget the constant C!

💡 **Tip:** Check your answer by differentiating!

What specific integral are you working on?`;
    }
    
    if (/quadratic|factor/i.test(content)) {
      return `📊 **Quadratic Equations**

For ax² + bx + c = 0:

**Method 1: Factoring**
Look for two numbers that multiply to ac and add to b

**Method 2: Quadratic Formula**
x = (-b ± √(b²-4ac)) / 2a

**Steps:**
1. Write in standard form
2. Identify a, b, and c
3. Choose your method
4. Solve and check!

Share your equation and I'll help you through it!`;
    }
    
    return `🧮 **Math Problem Detected**

I can help you solve this! Here's my approach:

1. **Identify** what type of problem this is
2. **Break down** the problem into smaller steps
3. **Apply** the relevant formulas or rules
4. **Check** the answer makes sense

What specific part would you like help with?`;
  }
  
  // Note-taking suggestions
  if (/note|summary|outline/i.test(content)) {
    return `📝 **Note-Taking Tips**

**Structure your notes:**
• Start with the main topic/heading
• Use bullet points for key concepts
• Include examples and diagrams
• Leave space for later additions

**Active learning:**
• Write questions in the margins
• Summarize sections in your own words
• Connect new ideas to what you already know

What topic are you taking notes on?`;
  }
  
  // Default helpful response
  return `👋 **I'm here to help!**

I can assist you with:
• **Math problems** - step-by-step solutions
• **Concept explanations** - clear breakdowns
• **Note organization** - structuring your thoughts
• **Study tips** - effective learning strategies

Just write or type your question, and I'll guide you through it!

💡 Try writing a math problem or asking about a topic you're studying.`;
}

app.listen(PORT, () => {
  console.log(`✨ AutoNote running at http://localhost:${PORT}`);
});

