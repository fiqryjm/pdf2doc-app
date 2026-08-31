# 🚀 Panduan Lengkap Deploy PDF2DOCX ke VPS + Cloudflare

Panduan langkah demi langkah untuk melakukan deploy aplikasi **PDF to DOCX Converter (Next.js 16 + Python)** ke VPS (Ubuntu/Debian) menggunakan **PM2 / Docker**, **Nginx Reverse Proxy**, dan **Cloudflare** (SSL & DNS).

---

## 📌 Prasyarat
- Sebuah VPS dengan OS **Ubuntu 22.04 / 24.04 LTS** atau Debian.
- Spesifikasi VPS minimal: **1 - 2 vCPU, RAM 1 - 2 GB**.
- Domain aktif yang sudah dihubungkan ke akun **Cloudflare**.

---

## 🛠️ METODE 1: Deploy Langsung dengan PM2 & Nginx (Direkomendasikan)

### Langkah 1: Update & Install Dependency di VPS
Login ke VPS via SSH (menggunakan Terminal/PuTTY):
```bash
ssh root@IP_VPS_ANDA
```

Jalankan perintah update dan install Node.js v20, Python 3, pip, dan Nginx:
```bash
# Update sistem
sudo apt update && sudo apt upgrade -y

# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install Python 3, pip, dan dependency C++ untuk OpenCV
sudo apt install -y python3 python3-pip python3-venv git nginx libgl1 libglib2.0-0

# Install PM2 secara global
sudo npm install -g pm2
```

---

### Langkah 2: Clone & Setup Aplikasi
```bash
# Pindah ke direktori web
cd /var/www

# Clone repository aplikasi Anda (atau upload file aplikasi)
git clone https://github.com/username/pdf2doc-app.git
cd pdf2doc-app

# Install dependency Python (pdf2docx)
python3 -m pip install pdf2docx --break-system-packages

# Install dependency Node.js
npm install

# Build Next.js untuk production
npm run build
```

---

### Langkah 3: Jalankan Aplikasi Menggunakan PM2
Gunakan file `ecosystem.config.cjs` yang sudah tersedia:
```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
*(Salin dan jalankan perintah `sudo env PATH=...` yang dimunculkan oleh `pm2 startup` agar aplikasi otomatis menyala saat server restart)*.

Untuk mengecek status aplikasi:
```bash
pm2 status
pm2 logs pdf2doc-app
```

---

### Langkah 4: Konfigurasi Nginx Reverse Proxy
Buat file konfigurasi Nginx untuk domain Anda:
```bash
sudo nano /etc/nginx/sites-available/pdf2doc
```

Isi dengan konfigurasi berikut (ganti `yourdomain.com` dengan domain Anda):
```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;

    # Batas ukuran upload file PDF (25 MB)
    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;

        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Timeout saat proses konversi dokumen besar
        proxy_connect_timeout 120s;
        proxy_send_timeout 120s;
        proxy_read_timeout 120s;
    }
}
```

Aktifkan konfigurasi Nginx dan restart service:
```bash
sudo ln -s /etc/nginx/sites-available/pdf2doc /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

---

## 🐳 METODE 2: Alternatif Deploy dengan Docker & Docker Compose

Jika Anda lebih menyukai container Docker:

```bash
# Install Docker & Docker Compose di VPS
sudo apt install -y docker.io docker-compose

# Masuk ke folder aplikasi
cd /var/www/pdf2doc-app

# Build dan jalankan container di background
docker-compose up -d --build
```
Aplikasi langsung aktif di port `3000` dan siap diarahkan ke Nginx seperti Langkah 4 di atas.

---

## ☁️ Konfigurasi Cloudflare (DNS, SSL, & Security)

### 1. Pengaturan DNS
1. Buka dashboard [Cloudflare](https://dash.cloudflare.com/) > pilih domain Anda > menu **DNS** > **Records**.
2. Tambahkan **A Record**:
   - **Type**: `A`
   - **Name**: `@` (atau subdomain misal `pdf`)
   - **IPv4 address**: `IP_PUBLIC_VPS_ANDA`
   - **Proxy status**: **Proxied (Awan Oranye)** *(Wajib aktif)*.
3. Tambahkan **CNAME** untuk `www` (opsional):
   - **Type**: `CNAME`
   - **Name**: `www`
   - **Target**: `@`
   - **Proxy status**: **Proxied**.

### 2. Pengaturan SSL / TLS
1. Di dashboard Cloudflare, buka menu **SSL/TLS**.
2. Ubah mode enkripsi menjadi **Full** atau **Flexible**:
   - Jika Anda tidak menginstal sertifikat SSL di Nginx VPS, pilih mode **Flexible** (Cloudflare mengenkripsi trafik pengunjung ke Cloudflare dengan HTTPS).
   - Atau gunakan **Certbot (Let's Encrypt)** di VPS lalu set mode ke **Full (strict)**:
     ```bash
     sudo apt install -y certbot python3-certbot-nginx
     sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
     ```

### 3. Pengaturan Upload Limit & Caching (Penting untuk PDF)
1. Buka menu **Rules** > **Page Rules** (atau Configuration Rules).
2. Di Cloudflare versi gratis, batas maksimal payload upload adalah **100 MB** (sangat cukup untuk PDF 10–25MB).
3. Pastikan endpoint `/api/*` tidak di-cache oleh Cloudflare:
   - URL: `yourdomain.com/api/*`
   - Setting: **Cache Level** = **Bypass**.

---

## 🔄 Cara Melakukan Update Aplikasi di Masa Mendatang

Jika Anda melakukan perubahan kode:
```bash
cd /var/www/pdf2doc-app
git pull
npm install
npm run build
pm2 restart pdf2doc-app
```
