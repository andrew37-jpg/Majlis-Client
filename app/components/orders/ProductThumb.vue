<script setup>
import ProductImage from './ProductImage.vue';
defineProps({name:String,imageUrl:String});
</script>
<template><span class="thumb product-thumbnail"><ProductImage :name="name" :image-url="imageUrl" /></span></template>
<style scoped>.product-thumbnail {flex-shrink:0;overflow:hidden;}</style>
