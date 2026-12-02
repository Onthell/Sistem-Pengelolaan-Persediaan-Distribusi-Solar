-- Fix password hash semua user ke password123 (bcrypt valid)
UPDATE users SET password_hash = '$2b$10$wcwRpTWnH5JtYucc.r4TzuYQ.Io7Mlf5gzrTiosROg.e2CWskCMHC';