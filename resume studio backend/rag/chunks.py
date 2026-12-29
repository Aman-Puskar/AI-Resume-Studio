from langchain_classic.text_splitter import RecursiveCharacterTextSplitter
# from pdf_loader import documents
# splitter = RecursiveCharacterTextSplitter(
#     separators=[
#         "\n\n", 
#         "\n",   
#         ". ",   
#         " ",     
#         ""       
#     ],
#     chunk_size = 1000,
#     chunk_overlap=100
# )
# # chunks = splitter.split_documents(documents=documents)
# print('splitted successfully!!')

def create_chunks(data):
        file_hash = data['file_hash']
        documents = data['documents']
        splitter = RecursiveCharacterTextSplitter(
            separators=[
                "\n\n", 
                "\n",   
                ". ",   
                " ",     
                ""       
            ],
            chunk_size = 2000,
            chunk_overlap=100
        )
        return {
                "documents":splitter.split_documents(documents),
                "file_hash":file_hash
                }
