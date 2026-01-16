import { GoogleGenAI, Type } from "@google/genai";
import { AIAnalysisResult } from "../types";

// Helper to safely get API Key
const getApiKey = () => process.env.API_KEY || '';

export const analyzeImageForWatermark = async (base64Image: string): Promise<AIAnalysisResult> => {
  const apiKey = getApiKey();
  if (!apiKey) {
    console.warn("No API Key found. Returning default AI analysis mock.");
    // Return a mock result if no key is present to prevent app crash
    return {
      recommendedPosition: { x: 85, y: 90 }, // Bottom right default
      recommendedColor: '#FFFFFF',
      recommendedOpacity: 0.8,
      reasoning: "API Key missing. Defaulting to safe bottom-right placement."
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    
    // Clean base64 string if needed
    const cleanBase64 = base64Image.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, '');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64
            }
          },
          {
            text: `Analyze this image to determine the best location for a watermark. 
            The watermark should NOT obscure the main subject (faces, main objects). 
            It should be placed in a negative space or low-detail area, preferably a corner.
            Suggest a contrasting color (Hex code) and optimal opacity.

            Return ONLY a valid JSON object with the following structure (no markdown):
            {
              "recommendedPosition": { "x": 0-100, "y": 0-100 },
              "recommendedColor": "#HexCode",
              "recommendedOpacity": 0.1-1.0,
              "reasoning": "Brief explanation"
            }`
          }
        ]
      }
      // Note: responseSchema and responseMimeType are not supported for gemini-2.5-flash-image
    });

    let text = response.text || '{}';
    // Clean potential markdown blocks
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();
    
    const result = JSON.parse(text);
    
    // Validate result structure
    if (!result.recommendedPosition) throw new Error("Invalid AI response structure");

    return result as AIAnalysisResult;

  } catch (error) {
    console.error("Gemini Analysis Failed:", error);
    // Fallback logic
    return {
      recommendedPosition: { x: 90, y: 90 },
      recommendedColor: '#FFFFFF',
      recommendedOpacity: 0.5,
      reasoning: "Analysis failed, using fallback."
    };
  }
};