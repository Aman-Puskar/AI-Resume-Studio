def clean(docs):
    # print(docs)
    # print('*'*20)
    # clean_text = '\n\n'.join(doc.page_content for doc in docs)
    # return clean_text
    print(docs)

    context = "\n\n".join(
    [
        f"""
        Source: {doc.metadata.get('source', 'Unknown')}
        Content: {doc.page_content}
        """
        for doc in docs
    ]
    )
    return context