<template>
  <section class="panel">
    <div class="row"><input type="file" @change="pick"><button @click="upload">Upload</button></div>
    <div class="table-wrap"><table><tr v-for="i in items" :key="i.id"><td>{{ i.name }}</td></tr></table></div>
  </section>
</template>
<script setup>
import { ref } from 'vue'
const items = ref([]); let file = null
const pick = e => file = e.target.files[0]
async function upload() {
  const device = innerWidth <= 640 ? 'mobile' : 'Desktop'
  await fetch('/api/items/upload', { method: 'POST',
    headers: { Authorization: 'Bearer demo-token', 'Content-Type': 'application/json', 'X-Device': device },
    body: JSON.stringify({ filename: file.name, size: file.size }) })
}
</script>
<style scoped>
.panel{width:100%;max-width:1200px;box-sizing:border-box;padding:16px}
.table-wrap{overflow-x:auto}
@media (max-width:640px){.panel{padding:8px}.row{flex-direction:column}button{width:100%}}
</style>
