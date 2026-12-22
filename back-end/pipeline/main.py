from .rag import KortexRAG

def run_hybrid_chat():
    print("Initializing Kortex...")
    try:
        rag = KortexRAG()
        print("\n--- Kortex is Online ---")
        while True:
            query = input("\nYour Question: ")
            if query.lower() in ['exit', 'quit']:
                rag.close()
                break
            result = rag.query(query)
            print(f"\nAI: {result['answer']}")
    except Exception as e:
        print(f"Failed to start RAG pipeline: {e}")

if __name__ == "__main__":
    run_hybrid_chat()