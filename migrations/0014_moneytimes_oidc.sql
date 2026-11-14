-- Register MoneyTimes as an OIDC client (early preview).

INSERT INTO oidc_client (client_id, redirect_origins) VALUES
  ('moneytimes', '["https://moneytimes.sockeyegames.org","https://moneytimes.dougkavanagh.workers.dev","http://localhost:5173","http://127.0.0.1:5173","http://localhost:5177","http://localhost:5180","http://localhost:5190","http://127.0.0.1:5190","capacitor://localhost","http://localhost","org.sockeyegames.moneytimes://callback"]');
