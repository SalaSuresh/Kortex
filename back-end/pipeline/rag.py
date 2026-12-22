from llama_index.vector_stores.chroma import ChromaVectorStore
from llama_index.core import VectorStoreIndex
from .db import get_chroma_collection, get_neo4j_driver, get_embeddings, get_llm

class Document:
    """Mock LangChain Document class to keep interface compatibility for retrieved text segments."""
    def __init__(self, page_content: str, metadata: dict = None):
        self.page_content = page_content
        self.metadata = metadata or {}

class KortexRAG:
    def __init__(self):
        self.embeddings = get_embeddings()
        
        # Load Chroma Vector DB
        self.chroma_collection = get_chroma_collection()
        self.vector_store = ChromaVectorStore(chroma_collection=self.chroma_collection)
        
        self.index = VectorStoreIndex.from_vector_store(
            self.vector_store,
            embed_model=self.embeddings
        )
        self.retriever = self.index.as_retriever(similarity_top_k=5)
        
        # Load Neo4j Graph
        self.driver = get_neo4j_driver()
            
        self.llm = get_llm(temperature=0.3)
        
        # Define the Hybrid Prompt
        self.prompt_extra = """
        You are a technical assistant for Kortex. 
        Use the provided Text Context AND the Graph Relationships to answer.

        GRAPH RELATIONSHIPS (Facts):
        {graph_context}

        TEXT CONTEXT (Details):
        {text_context}

        QUESTION: {question}

        ANSWER:"""

    def close(self):
        """Closes connection drivers."""
        if hasattr(self, 'driver'):
            self.driver.close()

    def delete_document_data(self, filename: str):
        """Delete document embeddings from Chroma and relationships from Neo4j."""
        # 1. Delete from Chroma
        try:
            self.chroma_collection.delete(where={"source": filename})
            print(f"Deleted chunks from Chroma for {filename}")
        except Exception as e:
            print(f"Error deleting from Chroma: {e}")

        # 2. Delete from Neo4j
        try:
            with self.driver.session() as session:
                # Delete relationships with source property matching filename
                session.run(
                    "MATCH ()-[r:RELATED_TO {source: $filename}]->() "
                    "DELETE r",
                    filename=filename
                )
                # Clean up any Entity nodes that have no relationships left
                session.run(
                    "MATCH (n:Entity) "
                    "WHERE NOT (n)--() "
                    "DELETE n"
                )
                print(f"Cleaned up relationships and orphaned entities for source: {filename}")
        except Exception as e:
            print(f"Error deleting from Neo4j: {e}")

    def clear_all_database(self):
        """Wipe all vector data from Chroma and all graph data from Neo4j."""
        # 1. Clear Chroma
        try:
            all_data = self.chroma_collection.get()
            ids = all_data.get("ids", [])
            if ids:
                self.chroma_collection.delete(ids=ids)
                print(f"Cleared {len(ids)} chunks from Chroma.")
        except Exception as e:
            print(f"Error clearing Chroma: {e}")

        # 2. Clear Neo4j
        try:
            with self.driver.session() as session:
                session.run("MATCH (n) DETACH DELETE n")
                print("Wiped all nodes and relationships in Neo4j.")
        except Exception as e:
            print(f"Error clearing Neo4j: {e}")

    def query(self, user_query: str):
        """Executes hybrid entity, semantic vector, keyword fallback, and graph DB search queries."""
        # 1. Entity Extraction
        entity_prompt = f"Identify the main technical entities (such as app names, team names, servers, locations, printer models, databases, IPs) in this question: '{user_query}'. Return them as a comma-separated list."
        extracted_entities = [e.strip() for e in self.llm.complete(entity_prompt).text.split(",") if e.strip()]
        
        # 2. Semantic Search
        nodes = self.retriever.retrieve(user_query)
        docs = []
        for n in nodes:
            docs.append(Document(page_content=n.node.text, metadata=n.node.metadata or {}))
        
        # 3. Keyword Search backup (guarantees retrieval of exact terms)
        keyword_docs = []
        try:
            all_db_data = self.chroma_collection.get()
            all_texts = all_db_data['documents']
            all_metadatas = all_db_data['metadatas'] or [{} for _ in all_texts]
            
            search_terms = [ent.lower() for ent in extracted_entities if len(ent) > 2]
            for word in user_query.replace("?", "").replace(",", "").replace(".", "").split():
                w = word.strip().lower()
                if len(w) > 3 and w not in ['what', 'with', 'your', 'that', 'this', 'from', 'have', 'were', 'they', 'some', 'main', 'find', 'does', 'show']:
                    search_terms.append(w)
            search_terms = list(set(search_terms))
            
            seen_contents = {d.page_content for d in docs}
            for idx, text in enumerate(all_texts):
                text_lower = text.lower()
                match_count = sum(1 for term in search_terms if term in text_lower)
                if match_count > 0:
                    if text not in seen_contents:
                        keyword_docs.append((match_count, Document(page_content=text, metadata=all_metadatas[idx])))
                        seen_contents.add(text)
            
            keyword_docs.sort(key=lambda x: x[0], reverse=True)
            for _, k_doc in keyword_docs[:3]:
                docs.append(k_doc)
        except Exception as e:
            print(f"Warning: Keyword search fallback failed: {e}")
            
        text_context = "\n\n".join([d.page_content for d in docs])

        # 4. Neo4j Graph Search
        graph_facts = []
        with self.driver.session() as session:
            for ent in extracted_entities:
                query_cypher = """
                MATCH (n:Entity)-[r:RELATED_TO]-(neighbor:Entity)
                WHERE toLower(n.name) CONTAINS toLower($entity)
                RETURN n.name AS node, r.relation AS relation, neighbor.name AS neighbor
                LIMIT 15
                """
                result = session.run(query_cypher, entity=ent)
                for record in result:
                    fact = f"{record['node']} {record['relation']} {record['neighbor']}"
                    if fact not in graph_facts:
                        graph_facts.append(fact)
                        
        graph_context = "\n".join(graph_facts) if graph_facts else "No specific graph facts found for this query."

        # 5. Generate Answer
        final_prompt = self.prompt_extra.format(
            graph_context=graph_context,
            text_context=text_context,
            question=user_query
        )
        response = self.llm.complete(final_prompt)

        return {
            "answer": response.text,
            "graph_facts": graph_facts,
            "text_chunks": [d.page_content for d in docs]
        }
