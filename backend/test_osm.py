from app.osm.osm_client import get_graph

graph = get_graph(
    latitude=16.5062,
    longitude=80.6480
)

print("Graph downloaded successfully!")
print(f"Nodes: {len(graph.nodes)}")
print(f"Edges: {len(graph.edges)}")