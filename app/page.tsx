/** @format */
"use client"
import React, { useState } from "react";
import { Brain, Send, Settings } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import StyleGuideSetup from "@/features/setup";
import Link from "next/link";

export default function LandingPage() {
    const [showSetup, setShowSetup] = useState(false);

  return (
    <>
      <div className="min-h-screen ">
        <div className="max-w-6xl mx-auto px-4 py-20">
          <div className="text-center mb-16">
            <h1 className="text-5xl font-bold mb-4">PostPilot</h1>
            <p className="text-xl text-gray-400">
              AI-powered social media on autopilot
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
            <div className="bg-gray-100 backdrop-blur-lg rounded-2xl p-8 border border-white/10 hover:border-white/20 transition-all">
              <div className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center mb-6">
                <Settings className="w-6 h-6 text-blue-400" />
              </div>
              <h3 className="text-2xl font-semibold mb-4">Setup Your Voice</h3>
              <p className="text-gray-400 leading-relaxed">
                Define your writing style, tone, and topics. Connect your social
                accounts. Set your posting schedule.
              </p>
            </div>

            <div className="bg-gray-100 backdrop-blur-lg rounded-2xl p-8 border border-white/10 hover:border-white/20 transition-all">
              <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-6">
                <Brain className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="text-2xl font-semibold mb-4">
                AI Generates Posts
              </h3>
              <p className="text-gray-400 leading-relaxed">
                Claude AI creates engaging content in your unique voice,
                optimized for each platform automatically.
              </p>
            </div>

            <div className="bg-gray-100 backdrop-blur-lg rounded-2xl p-8 border border-white/10 hover:border-white/20 transition-all">
              <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mb-6">
                <Send className="w-6 h-6 text-green-400" />
              </div>
              <h3 className="text-2xl font-semibold mb-4">Auto-Publishes</h3>
              <p className="text-gray-400 leading-relaxed">
                Posts go live on X and LinkedIn on schedule. Track engagement
                and refine your strategy over time.
              </p>
            </div>
          </div>

          <div className="text-center">
            <Link href="/setup">
              <Button
                onClick={() => setShowSetup(true)}
                variant="outline"
                className="bg-pilot-purple-primary text-white hover:text-white hover:bg-pilot-purple-hover cursor-pointer"
              >
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
