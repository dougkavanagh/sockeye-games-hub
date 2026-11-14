-- Register Graphical as an OIDC client (early preview).

INSERT INTO oidc_client (client_id, redirect_origins) VALUES
  ('graphical', '["https://graphical.sockeyegames.org","https://graphical.dougkavanagh.workers.dev","http://localhost:5173","http://127.0.0.1:5173","http://localhost:5177","http://localhost:5180","http://localhost:5185","http://127.0.0.1:5185","http://localhost:5190","http://127.0.0.1:5190","capacitor://localhost","http://localhost","org.sockeyegames.graphical://callback"]');
