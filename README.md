# NAMASTE ↔ ICD-11 Concept Mapping Admin App

A production MERN (MongoDB, Express, React, Node.js) application for mapping traditional medicine concepts from NAMASTE to ICD-11 TM2 using semantic search and LLM fallback.

## Features

- **Code System Management**: Upload NAMASTE CSV files and fetch ICD-11 data from WHO API
- **Vector Search Integration**: Semantic search using Pinecone embeddings
- **LLM Fallback**: OpenAI/LLaMA integration for ambiguous mappings
- **Concept Map Generation**: Automated mapping with configurable parameters
- **Admin Reports**: Curator report management with grouping and batch actions
- **Real-time Logs**: SSE streaming for long-running jobs
- **Dockerized Deployment**: Full container support with Docker Compose

## Architecture
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ Frontend │ │ Backend API │ │ MongoDB │
│ (React) │◄──►│ (Express) │◄──►│ (Database) │
└─────────────────┘ └─────────────────┘ └─────────────────┘
│
▼
┌─────────────────┐ ┌─────────────────┐
│ Pinecone │ │ OpenAI/LLM │
│ (Vector DB) │ │ (LLM Service) │
└─────────────────┘ └─────────────────┘

## Prerequisites

- Node.js 18+
- MongoDB 6+
- Docker & Docker Compose (for containerized deployment)
- Pinecone account & API key
- OpenAI/OpenRouter API key (for LLM fallback)

## Quick Start with Docker

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd namaste-icd-admin